// Shared between the Business model (server) and the registration form
// (client) so both stay in sync from one source.
export const BUSINESS_TYPES = [
  "BAKERY",
  "PHARMACY",
  "RESTAURANT",
  "GROCERY",
  "WATER_SUPPLIER",
  "FURNITURE",
  "OTHER",
];

// Shared between the registration form and Business Settings' Profile tab —
// both let the user pick a business type from the same enum.
export const BUSINESS_TYPE_LABELS = {
  BAKERY: "Bakery",
  PHARMACY: "Pharmacy",
  RESTAURANT: "Restaurant",
  GROCERY: "Grocery",
  WATER_SUPPLIER: "Water Supplier",
  FURNITURE: "Furniture",
  OTHER: "Other",
};
