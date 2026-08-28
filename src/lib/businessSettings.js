// Client-safe mirrors of server/constants/businessSettings.js's key names
// and labels — src/server/ is never imported into client components
// (PROGRESS.md architecture #3), so these lists are kept in sync by hand,
// same pattern as lib/orderStatus.js / lib/customerStatus.js.

export const STAFF_PERMISSION_FIELDS = [
  {
    key: "manageOrders",
    label: "Manage orders",
    description: "Create orders and change order status.",
  },
  {
    key: "manageCustomers",
    label: "Manage customers",
    description: "Add, edit, and deactivate customers.",
  },
  {
    key: "manageDeliveryStaff",
    label: "Manage delivery staff",
    description: "Add, edit, and change status/availability of delivery executives.",
  },
  {
    key: "assignDeliveries",
    label: "Assign deliveries",
    description: "Assign, reassign, and retry delivery executives on orders.",
  },
  {
    key: "manageComplaints",
    label: "Manage complaints",
    description: "Log complaints and update their resolution status.",
  },
  {
    key: "managePayments",
    label: "Manage payments",
    description: "Update an order's payment status.",
  },
  {
    key: "viewAnalytics",
    label: "View analytics",
    description: "Access the analytics dashboard.",
  },
  {
    key: "viewAuditLog",
    label: "View audit log",
    description: "See this business's security and activity audit log.",
  },
];

export const NOTIFICATION_PREFERENCE_FIELDS = [
  { key: "orderCreated", label: "Order created" },
  { key: "orderAssigned", label: "Order assigned to a delivery executive" },
  { key: "deliveryStarted", label: "Delivery started" },
  { key: "deliveryArrived", label: "Delivery executive arrived" },
  { key: "deliveryCompleted", label: "Delivery completed" },
  { key: "deliveryAttemptFailed", label: "Delivery attempt failed" },
  { key: "paymentReceived", label: "Payment received" },
  { key: "paymentFailed", label: "Payment failed" },
];
