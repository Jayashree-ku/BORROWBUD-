export type ConditionT = "new" | "like_new" | "good" | "fair" | "poor";
export type SharingT = "borrow" | "lend" | "exchange" | "donate";
export type ResourceStatusT =
  | "available"
  | "reserved"
  | "on_loan"
  | "donated"
  | "exchanged"
  | "suspended"
  | "removed";
export type RequestStatusT = "pending" | "accepted" | "rejected" | "cancelled";
export type TxStatusT =
  | "active"
  | "return_pending"
  | "completed"
  | "overdue"
  | "disputed"
  | "cancelled";
export type UserRoleT = "student" | "admin";
export type AccountStatusT = "active" | "suspended";
export type ReportTargetT = "resource" | "user" | "transaction";
export type ReportReasonT =
  | "inappropriate_listing"
  | "misleading_info"
  | "damaged_resource"
  | "unreturned_resource"
  | "misconduct"
  | "suspicious_account";
export type ReportStatusT = "open" | "under_review" | "resolved" | "dismissed";
export type ServiceModeT = "request" | "offer";
export type ServiceStatusT = "open" | "accepted" | "completed" | "cancelled" | "suspended";

export interface BranchRow {
  id: number;
  code: string;
  name: string;
}

export interface CategoryRow {
  id: number;
  name: string;
  slug: string;
}

export interface ProfileRow {
  id: string;
  full_name: string;
  personal_email: string;
  college_email: string | null;
  branch_id: number;
  academic_year: number;
  section: string;
  class_number: string;
  avatar_url: string | null;
  role: UserRoleT;
  status: AccountStatusT;
  identity_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface PublicProfileRow {
  id: string;
  full_name: string;
  branch_id: number;
  branch_code: string;
  branch_name: string;
  academic_year: number;
  avatar_url: string | null;
  identity_verified: boolean;
  status: AccountStatusT;
  joined_at: string;
}

export interface StudentPrivateRow {
  student_id: string;
  srn: string;
  contact_number: string;
  college_id_image_path: string | null;
}

export interface ResourceRow {
  id: string;
  owner_id: string;
  category_id: number;
  title: string;
  description: string;
  image_path: string | null;
  condition: ConditionT;
  sharing_type: SharingT;
  status: ResourceStatusT;
  max_loan_days: number | null;
  exchange_wanted: string | null;
  estimated_value: number | null;
  created_at: string;
  updated_at: string;
}

export interface TrustSummary {
  completed_count: number;
  on_time_return_rate: number | null;
  average_rating: number | null;
  review_count: number;
}
