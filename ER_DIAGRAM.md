# BORROWBUD — Entity-Relationship Diagram

```mermaid
erDiagram
  BRANCHES ||--o{ PROFILES : "belongs to"
  PROFILES ||--|| STUDENT_PRIVATE : "isolates PII"
  PROFILES ||--o{ RESOURCES : "owns"
  CATEGORIES ||--o{ RESOURCES : "categorizes"
  RESOURCES ||--o{ BORROW_REQUESTS : "receives"
  PROFILES ||--o{ BORROW_REQUESTS : "submits"
  BORROW_REQUESTS ||--o| TRANSACTIONS : "creates on accept"
  RESOURCES ||--o{ TRANSACTIONS : "tracked in"
  PROFILES ||--o{ TRANSACTIONS : "owner or borrower"
  TRANSACTIONS ||--o{ REVIEWS : "rated via"
  TRANSACTIONS ||--o{ CONTACT_CONSENTS : "mutual consent"
  PROFILES ||--o{ NOTIFICATIONS : "receives"
  PROFILES ||--o{ REPORTS : "files"
  PROFILES ||--o{ SERVICES : "creates or accepts"
  PROFILES ||--o{ ANNOUNCEMENTS : "authors"
  PROFILES ||--o{ ADMIN_ACTIONS : "audits"

  BRANCHES {
    smallint id PK
    text code UK
    text name
  }
  CATEGORIES {
    smallint id PK
    text name UK
    text slug UK
  }
  PROFILES {
    uuid id PK
    text full_name
    text personal_email UK
    text college_email UK
    smallint branch_id FK
    smallint academic_year
    text section
    text class_number
    user_role_t role
    account_status_t status
    boolean identity_verified
  }
  STUDENT_PRIVATE {
    uuid student_id PK
    text srn UK
    text contact_number
    text college_id_image_path
  }
  RESOURCES {
    uuid id PK
    uuid owner_id FK
    smallint category_id FK
    text title
    condition_t condition
    sharing_t sharing_type
    resource_status_t status
    smallint max_loan_days
    numeric estimated_value
    tsvector search
  }
  BORROW_REQUESTS {
    uuid id PK
    uuid resource_id FK
    uuid requester_id FK
    uuid offered_resource_id FK
    smallint requested_days
    request_status_t status
  }
  TRANSACTIONS {
    uuid id PK
    uuid request_id FK
    uuid resource_id FK
    uuid owner_id FK
    uuid borrower_id FK
    tx_status_t status
    date due_date
    timestamptz borrower_confirmed_return_at
    timestamptz owner_confirmed_return_at
    timestamptz completed_at
  }
  REVIEWS {
    uuid id PK
    uuid transaction_id FK
    uuid reviewer_id FK
    uuid reviewee_id FK
    smallint rating
  }
  CONTACT_CONSENTS {
    uuid transaction_id PK
    uuid user_id PK
    timestamptz consented_at
  }
```
