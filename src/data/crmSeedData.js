// Seed data for CRM Department Roles, Designations, and Provisioned Staff accounts
// Josh Pet Hub - Enterprise Department Structure

export const SEED_CRM_DEPARTMENTS = [
  {
    id: "dept_crm_ops",
    name: "CRM Operations & Administration",
    code: "CRM_OPS",
    description: "Central command, customer/provider onboarding oversight, and system coordination.",
    headRoleId: "crm_role_admin"
  },
  {
    id: "dept_support",
    name: "Customer Support",
    code: "CUST_SUPP",
    description: "Customer service grievances, support tickets, booking assistance, and refund reviews.",
    headRoleId: "crm_role_customer_support"
  },
  {
    id: "dept_service_ops",
    name: "Service Operations",
    code: "SERV_OPS",
    description: "Fulfillment, scheduling, and quality assurance for pet care bookings.",
    headRoleId: "crm_role_service_ops"
  },
  {
    id: "dept_finance",
    name: "Finance & Accounts",
    code: "FIN_ACC",
    description: "Revenue reconciliation, gateway settlement, provider payouts, and refunds.",
    headRoleId: "crm_role_finance"
  },
  {
    id: "dept_providers",
    name: "Provider Relations",
    code: "PROV_REL",
    description: "Service partner onboarding, KYC document verification, and subscriptions.",
    headRoleId: "crm_role_provider_relations"
  },
  {
    id: "dept_marketing",
    name: "Marketing & Growth",
    code: "MKTG_GRW",
    description: "Campaign creation, promotional coupons, lead management, and growth analytics.",
    headRoleId: "crm_role_marketing"
  }
];

export const SEED_CRM_DESIGNATIONS = [
  // 1. CRM Operations
  {
    id: "desig_ops_coord",
    departmentId: "dept_crm_ops",
    department: "CRM Operations & Administration",
    name: "Operations Coordinator",
    slug: "operations_coordinator",
    category: "Employee Designation",
    reportingTo: "CRM Admin / Operations Head",
    isHead: false,
    status: "Active",
    permissions: { view_customers: true, view_orders: true, view_bookings: true, manage_tasks: true }
  },
  {
    id: "desig_crm_exec",
    departmentId: "dept_crm_ops",
    department: "CRM Operations & Administration",
    name: "CRM Executive",
    slug: "crm_executive",
    category: "Employee Designation",
    reportingTo: "CRM Admin / Operations Head",
    isHead: false,
    status: "Active",
    permissions: { view_customers: true, manage_tasks: true }
  },

  // 2. Customer Support Department (Manager -> Executives)
  {
    id: "desig_email_support_exec",
    departmentId: "dept_support",
    department: "Customer Support",
    name: "Email Support Executive",
    slug: "email_support_executive",
    category: "Employee Designation",
    reportingTo: "Customer Support Manager",
    isHead: false,
    status: "Active",
    permissions: { view_tickets: true, manage_tickets: true, view_customers: true, update_assigned_tasks: true }
  },
  {
    id: "desig_call_support_exec",
    departmentId: "dept_support",
    department: "Customer Support",
    name: "Call Support Executive",
    slug: "call_support_executive",
    category: "Employee Designation",
    reportingTo: "Customer Support Manager",
    isHead: false,
    status: "Active",
    permissions: { view_tickets: true, manage_tickets: true, view_customers: true, update_assigned_tasks: true }
  },

  // 3. Service Operations
  {
    id: "desig_srv_ops_sup",
    departmentId: "dept_service_ops",
    department: "Service Operations",
    name: "Service Operations Supervisor",
    slug: "service_operations_supervisor",
    category: "Employee Designation",
    reportingTo: "Service Operations Manager",
    isHead: false,
    status: "Active",
    permissions: { view_bookings: true, manage_bookings: true, view_providers: true, manage_tasks: true }
  },

  // 4. Finance & Accounts
  {
    id: "desig_ref_exec",
    departmentId: "dept_finance",
    department: "Finance & Accounts",
    name: "Refund Executive",
    slug: "refund_executive",
    category: "Employee Designation",
    reportingTo: "Finance Manager",
    isHead: false,
    status: "Active",
    permissions: { view_finance: true, manage_finance: true, manage_tasks: true }
  },
  {
    id: "desig_payout_exec",
    departmentId: "dept_finance",
    department: "Finance & Accounts",
    name: "Payout Executive",
    slug: "payout_executive",
    category: "Employee Designation",
    reportingTo: "Finance Manager",
    isHead: false,
    status: "Active",
    permissions: { view_finance: true, view_providers: true, manage_tasks: true }
  },

  // 5. Provider Relations
  {
    id: "desig_prov_verif_exec",
    departmentId: "dept_providers",
    department: "Provider Relations",
    name: "Provider Verification Executive",
    slug: "provider_verification_executive",
    category: "Employee Designation",
    reportingTo: "Provider Relations Manager",
    isHead: false,
    status: "Active",
    permissions: { view_providers: true, manage_providers: true, manage_tasks: true }
  },
  {
    id: "desig_prov_supp_exec",
    departmentId: "dept_providers",
    department: "Provider Relations",
    name: "Provider Support Executive",
    slug: "provider_support_executive",
    category: "Employee Designation",
    reportingTo: "Provider Relations Manager",
    isHead: false,
    status: "Active",
    permissions: { view_providers: true, view_tickets: true, manage_tasks: true }
  },

  // 6. Marketing & Growth
  {
    id: "desig_mktg_exec",
    departmentId: "dept_marketing",
    department: "Marketing & Growth",
    name: "Digital Marketing Executive",
    slug: "digital_marketing_executive",
    category: "Employee Designation",
    reportingTo: "Marketing Manager",
    isHead: false,
    status: "Active",
    permissions: { view_leads: true, manage_leads: true, manage_tasks: true }
  },

  // Deprecated roles per Phase 1
  { id: "desig_deprec_dept_sup", department: "CRM Operations & Administration", name: "Department Supervisor", slug: "department_supervisor", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_rep_exec", department: "CRM Operations & Administration", name: "Reporting Executive", slug: "reporting_executive", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_comp_exec", department: "Customer Support", name: "Complaint Resolution Executive", slug: "complaint_resolution_executive", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_sched_exec", department: "Service Operations", name: "Service Scheduling Executive", slug: "service_scheduling_executive", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_book_coord", department: "Service Operations", name: "Booking Coordinator", slug: "booking_coordinator", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_bill_exec", department: "Finance & Accounts", name: "Billing Executive", slug: "billing_executive", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_soc_med", department: "Marketing & Growth", name: "Social Media Executive", slug: "social_media_executive", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_seo_exec", department: "Marketing & Growth", name: "SEO Executive", slug: "seo_executive", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_email_mkt", department: "Marketing & Growth", name: "Email Marketing Executive", slug: "email_marketing_executive", status: "Deprecated", permissions: {} },
  { id: "desig_deprec_content_mkt", department: "Marketing & Growth", name: "Content Marketing Executive", slug: "content_marketing_executive", status: "Deprecated", permissions: {} }
];

export const SEED_CRM_ROLES = [
  {
    id: "crm_role_admin",
    name: "CRM Admin / Operations Head",
    slug: "crm_admin",
    description: "Full administrative command: Manages departments, provisions CRM staff credentials, configures roles, and oversees platform-wide operations.",
    department: "CRM Operations & Administration",
    color: "#0F2E23",
    isSystem: true,
    isHead: true,
    status: "Active",
    permissions: {
      manage_staff: true,
      manage_roles: true,
      view_customers: true,
      manage_customers: true,
      view_leads: true,
      manage_leads: true,
      view_orders: true,
      manage_orders: true,
      view_bookings: true,
      manage_bookings: true,
      view_tickets: true,
      manage_tickets: true,
      manage_tasks: true,
      view_finance: true,
      manage_finance: true,
      view_providers: true,
      manage_providers: true,
      view_quality: true,
      manage_quality: true,
      view_tech: true,
      manage_tech: true,
      export_data: true
    },
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_role_customer_support",
    name: "Customer Support Manager",
    slug: "customer_support_manager",
    description: "Customer service grievances, support ticket resolution, SLA compliance, CSAT satisfaction ratings, and customer communication.",
    department: "Customer Support",
    color: "#0284C7",
    isSystem: true,
    isHead: true,
    status: "Active",
    permissions: {
      manage_staff: true,
      manage_roles: true,
      view_customers: true,
      manage_customers: true,
      view_leads: true,
      manage_leads: false,
      view_orders: true,
      manage_orders: false,
      view_bookings: true,
      manage_bookings: false,
      view_tickets: true,
      manage_tickets: true,
      manage_tasks: true,
      view_finance: false,
      manage_finance: false,
      view_providers: false,
      manage_providers: false,
      view_quality: false,
      manage_quality: false,
      view_tech: false,
      manage_tech: false,
      export_data: false
    },
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_role_service_ops",
    name: "Service Operations Manager",
    slug: "service_operations_manager",
    description: "Fulfillment and scheduling of pet bookings: grooming, veterinary consultations, boarding hostels, dog walking, training, and transport.",
    department: "Service Operations",
    color: "#059669",
    isSystem: true,
    isHead: true,
    status: "Active",
    permissions: {
      manage_staff: true,
      manage_roles: true,
      view_customers: true,
      manage_customers: true,
      view_leads: true,
      manage_leads: false,
      view_orders: false,
      manage_orders: false,
      view_bookings: true,
      manage_bookings: true,
      view_tickets: true,
      manage_tickets: false,
      manage_tasks: true,
      view_finance: false,
      manage_finance: false,
      view_providers: true,
      manage_providers: false,
      view_quality: false,
      manage_quality: false,
      view_tech: false,
      manage_tech: false,
      export_data: false
    },
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_role_finance",
    name: "Finance Manager",
    slug: "finance_manager",
    description: "Reconciliation of store and service revenue, payment gateway logs, customer refund approvals, and provider commission payouts.",
    department: "Finance & Accounts",
    color: "#10B981",
    isSystem: true,
    isHead: true,
    status: "Active",
    permissions: {
      manage_staff: true,
      manage_roles: true,
      view_customers: true,
      manage_customers: false,
      view_leads: false,
      manage_leads: false,
      view_orders: true,
      manage_orders: false,
      view_bookings: true,
      manage_bookings: false,
      view_tickets: false,
      manage_tickets: false,
      manage_tasks: true,
      view_finance: true,
      manage_finance: true,
      view_providers: true,
      manage_providers: false,
      view_quality: false,
      manage_quality: false,
      view_tech: false,
      manage_tech: false,
      export_data: true
    },
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_role_provider_relations",
    name: "Provider Relations Manager",
    slug: "provider_relations_manager",
    description: "Service partner onboarding, vetting licenses and medical certifications, provider satisfaction, and subscription status.",
    department: "Provider Relations",
    color: "#8B5CF6",
    isSystem: true,
    isHead: true,
    status: "Active",
    permissions: {
      manage_staff: true,
      manage_roles: true,
      view_customers: false,
      manage_customers: false,
      view_leads: false,
      manage_leads: false,
      view_orders: false,
      manage_orders: false,
      view_bookings: true,
      manage_bookings: false,
      view_tickets: true,
      manage_tickets: false,
      manage_tasks: true,
      view_finance: false,
      manage_finance: false,
      view_providers: true,
      manage_providers: true,
      view_quality: false,
      manage_quality: false,
      view_tech: false,
      manage_tech: false,
      export_data: true
    },
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_role_marketing",
    name: "Marketing Manager",
    slug: "marketing_manager",
    description: "Buyer inquiries, high-intent pet leads, promotional coupon redemptions, conversion analytics, and retention outreach.",
    department: "Marketing & Growth",
    color: "#EC4899",
    isSystem: true,
    isHead: true,
    status: "Active",
    permissions: {
      manage_staff: true,
      manage_roles: true,
      view_customers: true,
      manage_customers: false,
      view_leads: true,
      manage_leads: true,
      view_orders: false,
      manage_orders: false,
      view_bookings: false,
      manage_bookings: false,
      view_tickets: false,
      manage_tickets: false,
      manage_tasks: true,
      view_finance: false,
      manage_finance: false,
      view_providers: false,
      manage_providers: false,
      view_quality: false,
      manage_quality: false,
      view_tech: false,
      manage_tech: false,
      export_data: true
    },
    createdAt: "2026-11-17T06:00:00.000Z"
  },

  // Deprecated roles per Phase 1 (Kept for historical audit compliance, but marked Deprecated)
  {
    id: "crm_role_ecommerce",
    name: "E-commerce Manager",
    slug: "ecommerce_manager",
    description: "[DEPRECATED] Order fulfillment pipeline now managed under Service Operations and central inventory.",
    department: "CRM Operations & Administration",
    color: "#D97706",
    isSystem: false,
    status: "Deprecated",
    isActive: false,
    permissions: { view_orders: true, manage_orders: true, manage_tasks: true },
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_role_technical_support",
    name: "Technical Support Manager",
    slug: "technical_support_manager",
    description: "[DEPRECATED] Technical support and platform uptime now monitored at executive infrastructure level.",
    department: "CRM Operations & Administration",
    color: "#475569",
    isSystem: false,
    status: "Deprecated",
    isActive: false,
    permissions: { view_tech: true, manage_tech: true },
    createdAt: "2026-11-17T06:00:00.000Z"
  }
];

export const SEED_CRM_STAFF = [
  // 1. CRM Operations
  {
    id: "crm_usr_admin_02",
    name: "Vikram Malhotra",
    email: "vikram.ops@joshpetshub.com",
    password: "CrmStaff@123",
    phone: "+91 98765 43211",
    roleId: "desig_ops_coord",
    roleName: "Operations Coordinator",
    department: "CRM Operations & Administration",
    designationName: "Operations Coordinator",
    isActive: true,
    lastLogin: null,
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_usr_admin_03",
    name: "Ritu Saxena",
    email: "ritu.exec@joshpetshub.com",
    password: "CrmStaff@123",
    phone: "+91 98765 43212",
    roleId: "desig_crm_exec",
    roleName: "CRM Executive",
    department: "CRM Operations & Administration",
    designationName: "CRM Executive",
    isActive: true,
    lastLogin: null,
    createdAt: "2026-11-17T06:00:00.000Z"
  },

  // 2. Customer Support Department Staff
  {
    id: "crm_usr_support_02",
    name: "Kavya Menon",
    email: "support.mgr@joshpetshub.com",
    password: "CrmSupport@123",
    phone: "+91 98451 22334",
    roleId: "crm_role_customer_support",
    roleName: "Customer Support Manager",
    department: "Customer Support",
    designationId: "desig_support_head",
    designationName: "Customer Support Manager",
    isHead: true,
    isActive: true,
    lastLogin: "2026-11-21T02:34:15.582Z",
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_usr_support_email",
    name: "Pooja Sharma",
    email: "email.support@joshpetshub.com",
    password: "CrmEmailExec@123",
    phone: "+91 98451 22337",
    roleId: "desig_email_support_exec",
    roleName: "Email Support Executive",
    department: "Customer Support",
    designationId: "desig_email_support_exec",
    designationName: "Email Support Executive",
    reportingManagerId: "crm_usr_support_lead",
    isHead: false,
    isActive: true,
    lastLogin: "2026-11-21T08:00:22.000Z",
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_usr_support_call",
    name: "Vikram Singh",
    email: "call.support@joshpetshub.com",
    password: "CrmCallExec@123",
    phone: "+91 98451 22338",
    roleId: "desig_call_support_exec",
    roleName: "Call Support Executive",
    department: "Customer Support",
    designationId: "desig_call_support_exec",
    designationName: "Call Support Executive",
    reportingManagerId: "crm_usr_support_lead",
    isHead: false,
    isActive: true,
    lastLogin: "2026-11-21T08:10:05.000Z",
    createdAt: "2026-11-17T06:00:00.000Z"
  },

  // 3. Service Operations
  {
    id: "crm_usr_ops_03",
    name: "Arjun Nair",
    email: "service.ops@joshpetshub.com",
    password: "CrmOps@123",
    phone: "+91 98112 55443",
    roleId: "crm_role_service_ops",
    roleName: "Service Operations Manager",
    department: "Service Operations",
    designationName: "Service Operations Manager",
    isActive: true,
    lastLogin: "2026-11-17T08:41:28.452Z",
    createdAt: "2026-11-17T06:00:00.000Z"
  },

  // 4. Finance & Accounts
  {
    id: "crm_usr_fin_05",
    name: "Meera Iyer",
    email: "finance.mgr@joshpetshub.com",
    password: "CrmFinance@123",
    phone: "+91 98334 77889",
    roleId: "crm_role_finance",
    roleName: "Finance Manager",
    department: "Finance & Accounts",
    designationName: "Finance Manager",
    isActive: true,
    lastLogin: "2026-11-17T08:41:30.719Z",
    createdAt: "2026-11-17T06:00:00.000Z"
  },

  // 5. Provider Relations
  {
    id: "crm_usr_prov_06",
    name: "Rajesh Khanna",
    email: "providers.mgr@joshpetshub.com",
    password: "CrmPartner@123",
    phone: "+91 98445 88990",
    roleId: "crm_role_provider_relations",
    roleName: "Provider Relations Manager",
    department: "Provider Relations",
    designationName: "Provider Relations Manager",
    isActive: true,
    lastLogin: null,
    createdAt: "2026-11-17T06:00:00.000Z"
  },

  // 6. Marketing & Growth
  {
    id: "crm_usr_mktg_07",
    name: "Ananya Sen",
    email: "marketing.mgr@joshpetshub.com",
    password: "CrmMarketing@123",
    phone: "+91 98556 99001",
    roleId: "crm_role_marketing",
    roleName: "Marketing Manager",
    department: "Marketing & Growth",
    designationName: "Marketing Manager",
    isActive: true,
    lastLogin: "2026-11-18T04:13:53.870Z",
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_usr_mktg_sub_01",
    name: "Tanvi Goswami",
    email: "tanvi.mktg@joshpetshub.com",
    password: "CrmStaff@123",
    phone: "+91 98556 99002",
    roleId: "desig_mktg_exec",
    roleName: "Digital Marketing Executive",
    department: "Marketing & Growth",
    designationName: "Digital Marketing Executive",
    isActive: true,
    lastLogin: null,
    createdAt: "2026-11-17T06:00:00.000Z"
  },

  // Reassignment accounts (Phase 1 legacy staff preserved with reassignment flag)
  {
    id: "crm_usr_ecom_04",
    name: "Sunil Verma",
    email: "ecommerce.mgr@joshpetshub.com",
    password: "CrmEcom@123",
    phone: "+91 98223 66778",
    roleId: "crm_role_ecommerce",
    roleName: "E-commerce Manager",
    department: "CRM Operations & Administration",
    designationName: "E-commerce Coordinator",
    needsReassignment: true,
    isActive: true,
    lastLogin: null,
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_usr_tech_09",
    name: "Rohan Das",
    email: "tech.support@joshpetshub.com",
    password: "CrmTech@123",
    phone: "+91 98778 22334",
    roleId: "crm_role_technical_support",
    roleName: "Technical Support Manager",
    department: "CRM Operations & Administration",
    designationName: "Operations Coordinator",
    needsReassignment: true,
    isActive: true,
    lastLogin: null,
    createdAt: "2026-11-17T06:00:00.000Z"
  },
  {
    id: "crm_usr_1794969693065",
    name: "soorya",
    email: "sooryas650@gmail.com",
    password: "3629@Srm",
    phone: "+919789883629",
    roleId: "crm_role_admin",
    roleName: "CRM Admin / Operations Head",
    department: "CRM Operations & Administration",
    designationName: "Operations Head",
    isActive: true,
    lastLogin: "2026-11-18T02:48:35.832Z",
    createdAt: "2026-11-18T02:41:33.065Z"
  }
];
