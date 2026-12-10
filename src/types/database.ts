export type AppRole = 'customer' | 'staff' | 'owner'

export type ReservationStatus =
  | 'pending'
  | 'awaiting_payment'
  | 'payment_verification'
  | 'confirmed'
  | 'checked_in'
  | 'checked_out'
  | 'completed'
  | 'cancelled'
  | 'rejected'

export type PaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'awaiting_verification'
  | 'paid'
  | 'rejected'
  | 'refunded'

export type AvailabilityStatus = 'available' | 'occupied' | 'maintenance' | 'archived'

export type ReservationItemType = 'room' | 'pool' | 'facility' | 'venue' | 'package' | 'service'

export interface Profile {
  id: string
  email: string
  full_name: string
  phone: string | null
  avatar_url: string | null
  address: string | null
  theme_preference: 'light' | 'dark' | 'system'
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface UserRoleRow {
  id: string
  user_id: string
  role: AppRole
  created_at: string
}

export interface StaffProfile {
  id: string
  user_id: string
  employee_code: string
  department: string
  position: string
  hire_date: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface StaffPermission {
  id: string
  staff_user_id: string
  can_create_reservations: boolean
  can_verify_payments: boolean
  can_manage_checkin_checkout: boolean
  can_edit_prices: boolean
  can_manage_inquiries: boolean
  can_record_maintenance: boolean
  updated_at: string
}

export interface CustomerProfile {
  id: string
  user_id: string
  nationality: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  loyalty_points: number
  notes: string | null
  created_at: string
  updated_at: string
}

export interface RoomCategory {
  id: string
  name: string
  slug: string
  description: string | null
  base_rate: number
  is_active: boolean
  created_at: string
}

export interface Room {
  id: string
  category_id: string | null
  name: string
  room_number: string | null
  description: string
  capacity: number
  rate_per_night: number
  amenities: string[]
  images: string[]
  status: AvailabilityStatus
  maintenance_notes: string | null
  created_at: string
  updated_at: string
  room_categories?: RoomCategory | null
}

export interface SwimmingPool {
  id: string
  name: string
  pool_type: 'public' | 'private' | 'infinity' | 'kiddie'
  description: string
  capacity: number
  operating_hours: string
  hourly_rate: number
  day_pass_rate: number
  images: string[]
  status: AvailabilityStatus
  created_at: string
  updated_at: string
}

export interface Facility {
  id: string
  name: string
  category: string
  description: string
  capacity: number
  operating_hours: string
  rate: number
  rate_unit: 'per_hour' | 'per_session' | 'per_day'
  images: string[]
  status: AvailabilityStatus
  created_at: string
  updated_at: string
}

export interface EventVenue {
  id: string
  name: string
  description: string
  max_capacity: number
  base_rate: number
  amenities: string[]
  available_event_types: string[]
  images: string[]
  status: AvailabilityStatus
  created_at: string
  updated_at: string
}

export interface ResortService {
  id: string
  name: string
  category: string
  description: string
  price: number
  unit_label: string
  is_active: boolean
  created_at: string
}

export interface ResortPackage {
  id: string
  name: string
  package_type: string
  description: string
  price: number
  guest_capacity: number
  duration_label: string
  included_services: string[]
  included_facilities: string[]
  images: string[]
  is_available: boolean
  created_at: string
  updated_at: string
}

export interface Reservation {
  id: string
  reservation_code: string
  customer_id: string
  created_by: string
  reservation_type: 'accommodation' | 'pool' | 'facility' | 'event' | 'package' | 'mixed'
  check_in_date: string
  check_out_date: string
  start_time: string | null
  end_time: string | null
  guest_count: number
  event_type: string | null
  special_requests: string | null
  subtotal: number
  discount_amount: number
  tax_amount: number
  total_amount: number
  down_payment_required: number
  amount_paid: number
  status: ReservationStatus
  payment_status: PaymentStatus
  cancellation_reason: string | null
  cancelled_at: string | null
  created_at: string
  updated_at: string
  profiles?: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'> | null
  reservation_items?: ReservationItem[]
}

export interface ReservationItem {
  id: string
  reservation_id: string
  item_type: ReservationItemType
  item_id: string
  item_name: string
  quantity: number
  unit_price: number
  nights_or_units: number
  total_price: number
  metadata: Record<string, unknown>
}

export interface PaymentMethod {
  id: string
  name: string
  code: string
  account_name: string | null
  account_number: string | null
  instructions: string
  is_active: boolean
  created_at: string
}

export interface Payment {
  id: string
  reservation_id: string
  customer_id: string
  payment_method_id: string | null
  payment_method_name: string
  amount: number
  reference_number: string | null
  status: PaymentStatus
  verified_by: string | null
  verified_at: string | null
  rejection_reason: string | null
  notes: string | null
  created_at: string
  updated_at: string
  payment_receipts?: PaymentReceipt[]
  reservations?: Pick<Reservation, 'reservation_code' | 'total_amount' | 'customer_id'> | null
  profiles?: Pick<Profile, 'full_name' | 'email'> | null
}

export interface PaymentReceipt {
  id: string
  payment_id: string
  file_path: string
  file_url: string
  file_name: string
  uploaded_by: string
  created_at: string
}

export interface NotificationItem {
  id: string
  user_id: string
  title: string
  message: string
  category: string
  is_read: boolean
  action_url: string | null
  created_at: string
}

export interface MaintenanceRequest {
  id: string
  target_type: 'room' | 'pool' | 'facility' | 'venue' | 'general'
  target_id: string | null
  target_name: string
  title: string
  description: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'open' | 'in_progress' | 'resolved'
  reported_by: string
  assigned_to: string | null
  resolved_at: string | null
  created_at: string
  updated_at: string
}

export interface CustomerInquiry {
  id: string
  customer_id: string | null
  sender_name: string
  sender_email: string
  subject: string
  message: string
  status: 'open' | 'in_progress' | 'resolved'
  staff_reply: string | null
  replied_by: string | null
  replied_at: string | null
  created_at: string
}

export interface CustomerReview {
  id: string
  customer_id: string
  reservation_id: string | null
  rating: number
  title: string
  comment: string
  is_published: boolean
  created_at: string
  profiles?: Pick<Profile, 'full_name'> | null
}

export interface Announcement {
  id: string
  title: string
  content: string
  audience: 'all' | 'customers' | 'staff'
  is_active: boolean
  created_by: string
  created_at: string
}

export interface ActivityLog {
  id: string
  actor_id: string | null
  actor_role: string | null
  action: string
  entity_type: string
  entity_id: string | null
  details: Record<string, unknown>
  created_at: string
  profiles?: Pick<Profile, 'full_name' | 'email'> | null
}

export interface ResortSettings {
  id: string
  resort_name: string
  tagline: string | null
  contact_email: string
  contact_phone: string
  address: string
  check_in_time: string
  check_out_time: string
  down_payment_percentage: number
  tax_percentage: number
  cancellation_hours_notice: number
  currency: string
  updated_at: string
}
