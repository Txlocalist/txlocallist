import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import { logoutAction } from "@/app/actions/auth";
import styles from "@/app/dashboard/DashboardShell.module.css";
import DashboardFrame from "@/app/dashboard/DashboardFrame";
import { getCurrentSession } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/account-access";

/**
 * Admin layout shell using the shared dashboard styling
 * with admin-specific navigation and access gating.
 */
export async function AdminShell({ children, activeTab = "overview" }) {
  const session = await getCurrentSession().catch(() => null);
  const user = session?.user ?? null;

  if (!user || !isStaffRole(user.role)) {
    redirect("/login");
  }

  const isAdmin = user.role === "ADMIN";

  const tabs = [
    { id: "overview", label: "Overview", href: "/admin", icon: "dashboard" },
    { id: "posts", label: "Posts", href: "/admin/posts", icon: "inventory_2" },
    { id: "users", label: "Users", href: "/admin/users", icon: "group" },
    { id: "tags", label: "Tags", href: "/admin/tags", icon: "label" },
    ...(isAdmin
      ? [
          { id: "contacts", label: "Manage Contacts", href: "/admin/contacts", icon: "contacts" },
          { id: "other-businesses", label: "Import Businesses", href: "/admin/other-businesses", icon: "upload_file" },
          { id: "business-categories", label: "Business Categories", href: "/admin/categories/business", icon: "storefront" },
          { id: "event-categories", label: "Event Categories", href: "/admin/categories/event", icon: "event" },
          { id: "cities", label: "Cities", href: "/admin/cities", icon: "location_city" },
          { id: "settings", label: "Admin Tools", href: "/admin/settings", icon: "admin_panel_settings" },
        ]
      : []),
  ];

  const sectionTitles = {
    overview: "Admin Overview",
    posts: "Review Posts",
    users: "Manage Users",
    tags: "Manage Tags",
    cities: "Manage Cities",
    contacts: "Manage Contacts",
    "other-businesses": "Import Businesses",
    "business-categories": "Business Categories",
    "event-categories": "Event Categories",
    settings: "Admin Tools",
  };

  const userInitial = user?.email?.trim()?.charAt(0)?.toUpperCase() || "A";

  const navigation = (
        <aside className={styles.sidebar}>
          <div className={styles.sidebarHeader}>
            <Link href="/" className={styles.brandLink}>
              <div className={styles.brandMark}>
                <Image
                  src="/Main-Logo.svg"
                  alt="Texas Localist"
                  width={170}
                  height={82}
                  className={styles.brandImage}
                  priority
                />
              </div>
              <div className={styles.brandText}>
                <p className={styles.brandTitle}>{isAdmin ? "Admin Panel" : "Manager Panel"}</p>
                <p className={styles.brandSubtitle}>TX Localist</p>
              </div>
            </Link>
          </div>

          <Link href="/dashboard" className={styles.sidebarCta}>
            <span className="material-icons" aria-hidden="true">dashboard</span>
            User Dashboard
          </Link>

          <nav className={styles.sidebarNav}>
            {tabs.map((tab) => (
              <Link
                key={tab.id}
                href={tab.href}
                aria-current={activeTab === tab.id ? "page" : undefined}
                className={`${styles.navLink} ${activeTab === tab.id ? styles.navLinkActive : ""}`}
              >
                <span className={`material-icons ${styles.navLinkIcon}`} aria-hidden="true">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </Link>
            ))}
          </nav>

          <div className={styles.sidebarFooter}>
            <div
              className={styles.helpCard}
              style={{ borderLeft: "3px solid var(--retro-red)" }}
            >
              <p
                className={styles.helpEyebrow}
                style={{ color: "var(--retro-red)" }}
              >
                {isAdmin ? "Admin Access" : "Manager Access"}
              </p>
              <p className={styles.helpText}>
                {isAdmin
                  ? "Actions here affect all users and listings platform-wide."
                  : "Moderate content and review account status without changing roles or billing."}
              </p>
            </div>
          </div>
        </aside>
  );
  const account = (
            <div className={styles.topbarActions}>
              <div
                className={styles.profilePill}
                style={{
                  background: "rgba(214,73,51,0.08)",
                  border: "1.5px solid var(--retro-red)",
                }}
              >
                <div
                  className={styles.profileAvatar}
                  style={{ background: "var(--retro-red)", color: "white" }}
                >
                  {userInitial}
                </div>
                <div className={styles.profileText}>
                  <span className={styles.profileEmail}>{user.email}</span>
                  <span
                    className={styles.profileRole}
                    style={{ color: "var(--retro-red)" }}
                  >
                    {user.role}
                  </span>
                </div>
              </div>

              <form action={logoutAction} className={styles.logoutForm}>
                <button
                  type="submit"
                  className={styles.logoutButton}
                  style={{
                    borderColor: "rgba(214, 73, 51, 0.22)",
                    color: "var(--retro-red)",
                  }}
                >
                  <span className="material-icons" aria-hidden="true">
                    logout
                  </span>
                  <span>Log out</span>
                </button>
              </form>
            </div>
  );

  return (
    <DashboardFrame title={sectionTitles[activeTab] || "Admin"} navigation={navigation} account={account} menuLabel={isAdmin ? "Admin navigation" : "Manager navigation"}>
      {children}
    </DashboardFrame>
  );
}
