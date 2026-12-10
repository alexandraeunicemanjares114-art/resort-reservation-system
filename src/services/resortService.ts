import { supabase } from '@/lib/supabase'
import type {
  ActivityLog,
  Announcement,
  CustomerInquiry,
  CustomerReview,
  EventVenue,
  Facility,
  MaintenanceRequest,
  Payment,
  PaymentMethod,
  Reservation,
  ReservationItemType,
  ReservationStatus,
  ResortPackage,
  ResortService,
  ResortSettings,
  Room,
  RoomCategory,
  SwimmingPool,
} from '@/types/database'

export interface ResortCatalog {
  settings: ResortSettings | null
  categories: RoomCategory[]
  rooms: Room[]
  pools: SwimmingPool[]
  facilities: Facility[]
  venues: EventVenue[]
  services: ResortService[]
  packages: ResortPackage[]
  paymentMethods: PaymentMethod[]
  announcements: Announcement[]
  reviews: CustomerReview[]
}

export async function fetchResortCatalog(): Promise<ResortCatalog> {
  const [
    settingsRes,
    categoriesRes,
    roomsRes,
    poolsRes,
    facilitiesRes,
    venuesRes,
    servicesRes,
    packagesRes,
    methodsRes,
    announcementsRes,
    reviewsRes,
  ] = await Promise.all([
    supabase.from('resort_settings').select('*').limit(1).maybeSingle(),
    supabase.from('room_categories').select('*').order('base_rate'),
    supabase.from('rooms').select('*, room_categories(*)').order('rate_per_night'),
    supabase.from('swimming_pools').select('*').order('name'),
    supabase.from('facilities').select('*').order('name'),
    supabase.from('event_venues').select('*').order('base_rate'),
    supabase.from('resort_services').select('*').order('category'),
    supabase.from('resort_packages').select('*').order('price'),
    supabase.from('payment_methods').select('*').order('name'),
    supabase.from('announcements').select('*').eq('is_active', true).order('created_at', { ascending: false }),
    supabase
      .from('customer_reviews')
      .select('*, profiles(full_name)')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  return {
    settings: (settingsRes.data as ResortSettings | null) ?? null,
    categories: (categoriesRes.data as RoomCategory[]) ?? [],
    rooms: (roomsRes.data as Room[]) ?? [],
    pools: (poolsRes.data as SwimmingPool[]) ?? [],
    facilities: (facilitiesRes.data as Facility[]) ?? [],
    venues: (venuesRes.data as EventVenue[]) ?? [],
    services: (servicesRes.data as ResortService[]) ?? [],
    packages: (packagesRes.data as ResortPackage[]) ?? [],
    paymentMethods: (methodsRes.data as PaymentMethod[]) ?? [],
    announcements: (announcementsRes.data as Announcement[]) ?? [],
    reviews: (reviewsRes.data as CustomerReview[]) ?? [],
  }
}

export async function checkItemAvailability(
  itemType: ReservationItemType,
  itemId: string,
  startDate: string,
  endDate: string
): Promise<{ available: boolean; remaining_capacity: number; reason: string | null }> {
  const { data, error } = await supabase.rpc('check_item_availability', {
    p_item_type: itemType,
    p_item_id: itemId,
    p_start_date: startDate,
    p_end_date: endDate,
  })
  if (error) throw error
  return data as { available: boolean; remaining_capacity: number; reason: string | null }
}

export interface CreateReservationPayload {
  customerId: string
  reservationType: 'accommodation' | 'pool' | 'facility' | 'event' | 'package' | 'mixed'
  checkInDate: string
  checkOutDate: string
  guestCount: number
  items: { item_type: ReservationItemType; item_id: string; quantity: number }[]
  eventType?: string
  startTime?: string
  endTime?: string
  specialRequests?: string
}

export async function createReservationAtomic(
  payload: CreateReservationPayload
): Promise<Reservation> {
  const { data, error } = await supabase.rpc('create_reservation_atomic', {
    p_customer_id: payload.customerId,
    p_reservation_type: payload.reservationType,
    p_check_in_date: payload.checkInDate,
    p_check_out_date: payload.checkOutDate,
    p_guest_count: payload.guestCount,
    p_items: payload.items,
    p_event_type: payload.eventType || null,
    p_start_time: payload.startTime || null,
    p_end_time: payload.endTime || null,
    p_special_requests: payload.specialRequests || null,
  })
  if (error) throw error
  return data as Reservation
}

export async function fetchCustomerReservations(customerId: string): Promise<Reservation[]> {
  const { data, error } = await supabase
    .from('reservations')
    .select('*, reservation_items(*)')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as Reservation[]) ?? []
}

export async function fetchAllReservations(): Promise<Reservation[]> {
  const { data, error } = await supabase
    .from('reservations')
    .select('*, profiles!reservations_customer_id_fkey(id, full_name, email, phone), reservation_items(*)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as Reservation[]) ?? []
}

export async function updateReservationStatus(
  reservationId: string,
  newStatus: ReservationStatus,
  options?: { note?: string; keycardNumber?: string; extraCharges?: number }
): Promise<Reservation> {
  const { data, error } = await supabase.rpc('update_reservation_status', {
    p_reservation_id: reservationId,
    p_new_status: newStatus,
    p_note: options?.note ?? null,
    p_keycard_number: options?.keycardNumber ?? null,
    p_extra_charges: options?.extraCharges ?? 0,
  })
  if (error) throw error
  return data as Reservation
}

export async function uploadPaymentReceiptFile(
  userId: string,
  file: File
): Promise<{ path: string; url: string; name: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${userId}/${Date.now()}_${safeName}`
  const { error } = await supabase.storage.from('payment-receipts').upload(path, file, {
    upsert: false,
    contentType: file.type,
  })
  if (error) throw error
  const { data: signed } = await supabase.storage
    .from('payment-receipts')
    .createSignedUrl(path, 60 * 60 * 24 * 30)
  return {
    path,
    url: signed?.signedUrl ?? path,
    name: file.name,
  }
}

export async function getReceiptSignedUrl(filePath: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from('payment-receipts')
    .createSignedUrl(filePath, 60 * 15)
  if (error) return null
  return data.signedUrl
}

export async function submitPaymentProof(params: {
  reservationId: string
  paymentMethodId: string
  amount: number
  referenceNumber: string
  notes?: string
  filePath?: string
  fileUrl?: string
  fileName?: string
}): Promise<Payment> {
  const { data, error } = await supabase.rpc('submit_payment_proof', {
    p_reservation_id: params.reservationId,
    p_payment_method_id: params.paymentMethodId,
    p_amount: params.amount,
    p_reference_number: params.referenceNumber,
    p_notes: params.notes ?? null,
    p_file_path: params.filePath ?? null,
    p_file_url: params.fileUrl ?? null,
    p_file_name: params.fileName ?? null,
  })
  if (error) throw error
  return data as Payment
}

export async function fetchCustomerPayments(customerId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('*, payment_receipts(*), reservations(reservation_code, total_amount, customer_id)')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as Payment[]) ?? []
}

export async function fetchAllPayments(): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select(
      '*, payment_receipts(*), reservations(reservation_code, total_amount, customer_id), profiles!payments_customer_id_fkey(full_name, email)'
    )
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as Payment[]) ?? []
}

export async function verifyPayment(
  paymentId: string,
  approved: boolean,
  rejectionReason?: string
): Promise<Payment> {
  const { data, error } = await supabase.rpc('verify_payment', {
    p_payment_id: paymentId,
    p_approved: approved,
    p_rejection_reason: rejectionReason ?? null,
  })
  if (error) throw error
  return data as Payment
}

export async function fetchInquiries(customerId?: string): Promise<CustomerInquiry[]> {
  let q = supabase.from('customer_inquiries').select('*').order('created_at', { ascending: false })
  if (customerId) q = q.eq('customer_id', customerId)
  const { data, error } = await q
  if (error) throw error
  return (data as CustomerInquiry[]) ?? []
}

export async function fetchMaintenanceRequests(): Promise<MaintenanceRequest[]> {
  const { data, error } = await supabase
    .from('maintenance_requests')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as MaintenanceRequest[]) ?? []
}

export async function fetchActivityLogs(limit = 60): Promise<ActivityLog[]> {
  const { data, error } = await supabase
    .from('activity_logs')
    .select('*, profiles(full_name, email)')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data as ActivityLog[]) ?? []
}
