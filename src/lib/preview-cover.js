// The keys correspond to the desktop/mobile artwork pairs in public/preview-covers.
const labelsByCover = {
  "heating-plumbing-hvac": [
    "Heating & Plumbing", "HVAC", "Heating", "Plumbing", "Plumber", "Plumbers",
    "Air Conditioning Contractors & Systems", "Air Conditioning Equipment & Systems",
    "Air Conditioning Service & Repair", "Heating Contractors & Specialties", "Furnace Repair & Cleaning",
    "Boiler Repair & Cleaning", "Water Heater Repair", "Water Heaters", "Plumbing-Drain & Sewer Cleaning",
    "Plumbing Contractors-Commercial & Industrial", "Sewer Cleaners & Repairers", "Backflow Prevention Devices & Services",
  ],
  "handyman-building-contractor": [
    "Handyman", "Handyman Services", "Building Contractor", "Contractor", "General Contractors",
    "Building Contractors", "Home Builders", "Home Improvements", "Altering & Remodeling Contractors",
    "Bathroom Remodeling", "Kitchen Planning & Remodeling Service", "Roofing Contractors", "Electricians",
    "Carpenters", "Foundation Contractors", "Masonry Contractors", "Concrete Contractors", "Painting Contractors",
    "Building Contractors-Commercial & Industrial", "Flooring Contractors", "Plastering Contractors",
  ],
  "moving-removal-cleaning": [
    "Moving", "Removal", "Cleaning", "Movers", "Movers & Full Service Storage", "Relocation Service",
    "Movers-Commercial & Industrial", "Moving Services-Labor & Materials", "Piano & Organ Moving",
    "House & Building Movers & Raising", "House Cleaning", "Cleaning Contractors", "Janitorial Service",
    "Carpet & Rug Cleaners", "Building Cleaning-Exterior", "Junk Removal",
  ],
  landscaping: [
    "Landscape Contractors", "Landscaping & Lawn Services", "Landscape Designers & Consultants",
    "Lawn Maintenance", "Gardeners", "Arborists", "Tree Service", "Sod & Sodding Service",
    "Sprinklers-Garden & Lawn, Installation & Service", "Irrigation Systems & Equipment",
  ],
  "automotive-services": [
    "Auto Repair", "Auto Repair & Service", "Automobile Body Repairing & Painting", "Automobile Detailing",
    "Automobile Diagnostic Service", "Auto Transmission", "Auto Oil & Lube", "Brake Repair", "Car Wash",
    "Automotive Tune Up Service", "Automobile Electric Service", "Truck Service & Repair", "Auto Engine Rebuilding",
    "Wheel Alignment-Frame & Axle Servicing-Automotive", "Windshield Repair", "Automobile Air Conditioning Equipment-Service & Repair",
  ],
  "health-fitness": [
    "Health", "Fitness", "Gym", "Gymnasiums", "Health Clubs", "Personal Fitness Trainers", "Yoga Studio",
    "Yoga Instruction", "Exercise & Physical Fitness Programs", "Health & Fitness Program Consultants",
    "Physical Fitness Consultants & Trainers", "Martial Arts Instruction", "Physical Therapy", "Physical Therapy Clinics",
    "Chiropractors & Chiropractic Services", "Sports Medicine & Injuries Treatment",
  ],
  "beauty-spa-salon": [
    "Beauty", "Spa", "Salon", "Beauty Salons", "Hair Salon", "Hair Stylist", "Hair Stylists", "Barbers",
    "Esthetician", "Massage", "Massage Therapist", "Massage Therapists", "Medical Spas", "Day Spas",
    "Nail Salons", "Permanent Make-Up",
  ],
  "pet-services": [
    "Pets", "Pet Grooming", "Veterinarians", "Veterinary Clinics & Hospitals", "Veterinarian Emergency Services",
    "Pet Boarding & Kennels", "Kennels", "Dog Training", "Dog Day Care", "Pet Sitting & Exercising Services",
    "Pet Specialty Services", "Pet Stores", "Pet Cemeteries & Crematories", "Dog & Cat Grooming & Supplies",
  ],
  "music-venues-artists": [
    "Music", "Music Venue", "Concert Venue", "Live Music", "Musicians", "Concert Halls", "Disc Jockeys",
    "Bands & Orchestras", "Music Schools", "Music Instruction-Instrumental", "Music Instruction-Vocal",
    "Music Stores", "Musical Instruments", "Musical Instruments-Repair", "Recording Service-Sound & Video", "Karaoke",
  ],
  "food-and-beverage": [
    "Food", "Beverage", "Food & Drink", "Bar", "Bars", "Bar & Grills", "Brew Pubs", "Restaurant", "Restaurants",
    "Bakery", "Bakeries", "Baked Goods", "BBQ", "Cafe", "Coffee", "Coffee Shops", "Catering", "Caterers",
    "Diner", "Donuts", "Food Truck", "Italian", "Mexican", "Seafood", "Tex-Mex", "Pizza", "Sushi Bars",
    "American Restaurants", "Mexican Restaurants", "Barbecue Restaurants", "Italian Restaurants", "Chinese Restaurants",
    "Chicken Restaurants", "Japanese Restaurants", "Thai Restaurants", "Mediterranean Restaurants", "Seafood Restaurants",
    "Creole & Cajun Restaurants", "Asian Restaurants", "Family Style Restaurants", "Hamburgers & Hot Dogs",
    "Breakfast, Brunch & Lunch Restaurants", "Take Out Restaurants",
  ],
};

function normalizeLabel(label) {
  return label.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/\band\b|&/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
}

const covers = new Map();
for (const [key, aliases] of Object.entries(labelsByCover)) {
  for (const label of [key, ...aliases]) covers.set(normalizeLabel(label), key);
}

export function matchPreviewCover(labels = "") {
  for (const label of labels.split(";")) {
    const cover = covers.get(normalizeLabel(label));
    if (cover) return cover;
  }
  return null;
}
