import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { parse } from "dotenv";
import pg from "pg";
import { validateRuntimeConfiguration } from "../src/lib/runtime-config.mjs";
const target = "e09047b795842aaec5589dd2f7e68fc7033f098f3c9bc29ea2c06d5bfb830f5a";
const migration = "20261116000000_business_prospects";
const folder = path.resolve(".vercel/backups/business-prospects-20261116");
const dumpFile = path.join(folder,"before.dump"), manifestFile = path.join(folder,"manifest.json");
const sha = (value) => createHash("sha256").update(value).digest("hex");
const mode = process.argv[2];
const env = {...parse(fs.readFileSync(".env")),NODE_ENV:"production",TX_LOCALIST_ENV:"production",TX_LOCALIST_DATABASE_ENV:"production"};
async function main() {
  if(process.versions.node.split(".")[0]!=="22" || !["audit","backup","migrate","cleanup","verify"].includes(mode)) throw new Error("Use Node 22 and a supported release mode.");
  if(!validateRuntimeConfiguration(env,{environment:"production"}).ok) throw new Error("Production configuration invalid.");
  for(const key of ["DATABASE_URL","DATABASE_URL_UNPOOLED"]) {
    const url=new URL(env[key]);
    if(sha(url.hostname.replace(/-pooler(?=\.)/,"")+":"+(url.port||"5432")+url.pathname)!==target) throw new Error("Production target mismatch.");
  }
  const databaseTarget=new URL(env.DATABASE_URL_UNPOOLED);databaseTarget.searchParams.set("sslmode","verify-full");
  const db=new pg.Client({connectionString:databaseTarget.href,connectionTimeoutMillis:15000});await db.connect();
  try {
    const history=(await db.query("SELECT migration_name,finished_at,rolled_back_at,checksum FROM _prisma_migrations ORDER BY started_at")).rows;
    if(history.some(r=>!r.finished_at&&!r.rolled_back_at)) throw new Error("Unresolved migration.");
    const local=fs.readdirSync("prisma/migrations",{withFileTypes:true}).filter(x=>x.isDirectory()&&/^\d/.test(x.name)).map(x=>x.name);
    const applied=history.filter(r=>r.finished_at&&!r.rolled_back_at),pending=local.filter(n=>!applied.some(r=>r.migration_name===n));
    if(pending.some(n=>n!==migration)||applied.some(r=>!local.includes(r.migration_name))) throw new Error("Unexpected migration history.");
    for(const row of applied) {
      const source=fs.readFileSync("prisma/migrations/"+row.migration_name+"/migration.sql","utf8").replace(/\r\n/g,"\n");
      if(![sha(fs.readFileSync("prisma/migrations/"+row.migration_name+"/migration.sql")),sha(source),sha(source.replace(/\n/g,"\r\n"))].includes(row.checksum)) throw new Error("Applied migration checksum mismatch.");
    }
    async function legacy() {return {rows:(await db.query('SELECT * FROM "ImportedBusiness" ORDER BY "id"')).rows,state:(await db.query('SELECT * FROM "BusinessImportState" ORDER BY "id"')).rows};}
    async function protectedDigest() {
      const output={};
      for(const table of ["Business","User","Subscription","Event"]) output[table]=(await db.query('SELECT COUNT(*)::int AS count,md5(COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t."id")::text,\'\')) AS digest FROM "'+table+'" t')).rows[0];
      return output;
    }
    const before=await legacy();
    if(mode==="audit"){console.log(JSON.stringify({target,pending,legacyCount:before.rows.length,importRevision:before.state[0]?.revision,protectedTables:await protectedDigest(),site:env.NEXT_PUBLIC_SITE_URL}));return;}
    if(mode==="backup"){
      if(before.rows.length!==680) throw new Error("Expected exactly the reported 680 legacy imports; stop for review.");
      if(fs.existsSync(manifestFile)||fs.existsSync(dumpFile)) throw new Error("Backup exists; do not overwrite.");
      fs.mkdirSync(folder,{recursive:true});
      const url=new URL(env.DATABASE_URL_UNPOOLED);
      const result=spawnSync(path.resolve(".vercel/pgsql17/pg_dump.exe"),["--format=custom","--no-owner","--no-acl","--lock-wait-timeout=10000","--file",dumpFile],{env:{...process.env,PGHOST:url.hostname,PGPORT:url.port||"5432",PGDATABASE:decodeURIComponent(url.pathname.slice(1)),PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGSSLMODE:"require",PGCONNECT_TIMEOUT:"15"},encoding:"utf8",timeout:120000,windowsHide:true});
      if(result.status!==0)throw new Error("Backup failed; provider details withheld.");
      const catalog=spawnSync(path.resolve(".vercel/pgsql17/pg_restore.exe"),["--list",dumpFile],{encoding:"utf8",timeout:30000,windowsHide:true});
      if(catalog.status!==0||!["ImportedBusiness","BusinessImportState","Business","User","Subscription"].every(n=>catalog.stdout.includes("TABLE DATA public "+n+" ")))throw new Error("Backup catalog invalid.");
      if(sha(JSON.stringify(before))!==sha(JSON.stringify(await legacy())))throw new Error("Legacy records changed during backup.");
      fs.writeFileSync(path.join(folder,"legacy.json"),JSON.stringify(before,null,2),{flag:"wx"});
      fs.writeFileSync(manifestFile,JSON.stringify({target,createdAt:new Date().toISOString(),legacyCount:680,legacyHash:sha(JSON.stringify(before)),dumpSha256:sha(fs.readFileSync(dumpFile)),migrationSha256:sha(fs.readFileSync("prisma/migrations/"+migration+"/migration.sql")),protectedTables:await protectedDigest()},null,2),{flag:"wx"});
      console.log(JSON.stringify({folder,legacyCount:680,bytes:fs.statSync(dumpFile).size,catalogVerified:true}));return;
    }
    const manifest=JSON.parse(fs.readFileSync(manifestFile));
    if(manifest.target!==target||manifest.dumpSha256!==sha(fs.readFileSync(dumpFile))||manifest.migrationSha256!==sha(fs.readFileSync("prisma/migrations/"+migration+"/migration.sql")))throw new Error("Backup or migration proof mismatch.");
    if(mode==="migrate"&&pending.length){
      const result=spawnSync(process.execPath,["node_modules/prisma/build/index.js","migrate","deploy"],{env:{...process.env,...env},encoding:"utf8",timeout:150000,windowsHide:true});
      fs.writeFileSync(path.join(folder,"migration.log"),(result.stdout||"")+(result.stderr||""));
      if(result.status!==0)throw new Error("Migration failed; inspect history before retrying.");
    }
    const installed=(await db.query("SELECT checksum FROM _prisma_migrations WHERE migration_name=$1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL",[migration])).rows[0];
    if(!installed||installed.checksum!==manifest.migrationSha256)throw new Error("Campaign migration not verified.");
    if(mode==="cleanup"){
      await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
      try {
        for(const key of ["txlocalist:city-management","txlocalist:categories:business","txlocalist:business-import","txlocalist:business-prospects"])await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",[key]);
        await db.query('LOCK TABLE "ImportedBusiness","BusinessImportState" IN EXCLUSIVE MODE');
        const reviewed=await legacy();
        if(reviewed.rows.length!==680||sha(JSON.stringify(reviewed))!==manifest.legacyHash)throw new Error("Legacy cleanup scope changed.");
        const protectedBefore=await protectedDigest();
        const deleted=await db.query('DELETE FROM "ImportedBusiness" WHERE "id"=ANY($1::text[]) RETURNING "id"',[reviewed.rows.map(r=>r.id)]);
        if(deleted.rowCount!==680)throw new Error("Legacy cleanup count mismatch.");
        await db.query('UPDATE "BusinessImportState" SET "revision"="revision"+1,"lastImportedAt"=NULL,"lastFileName"=NULL,"lastImportedBy"=NULL,"lastFileHash"=NULL WHERE "id"=ANY($1::text[])',[reviewed.state.map(r=>r.id)]);
        await db.query('INSERT INTO "AuditLog" ("id","action","entity","entityId","meta","createdAt") VALUES ($1,$2,$3,$4,$5,CURRENT_TIMESTAMP)',[randomUUID(),"LEGACY_IMPORTS_REMOVE","ImportedBusiness",manifest.legacyHash,JSON.stringify({count:680,reason:"Approved private business-preview rollout",backupHash:manifest.dumpSha256})]);
        if(JSON.stringify(await protectedDigest())!==JSON.stringify(protectedBefore))throw new Error("Protected data changed in cleanup.");
        await db.query("COMMIT");console.log(JSON.stringify({removed:680,legacyRemaining:0,protectedTablesUnchanged:true,folder}));
      }catch(error){await db.query("ROLLBACK");throw error;}
      return;
    }
    console.log(JSON.stringify({migrationVerified:true,legacyRemaining:(await legacy()).rows.length,backupVerified:true,protectedTables:await protectedDigest()}));
  }finally{await db.end();}
}
main().catch(error=>{console.error(/^(Use |Production |Unresolved |Unexpected |Applied |Expected |Backup |Legacy |Protected |Campaign |Migration )/.test(error.message)?error.message:"Release check failed; connection details withheld.");process.exitCode=1;});
