-- ============================================================================
-- Azure Cove Resort & Sanctuary - Initial Seed Catalog & Settings
-- Safe to run repeatedly (idempotent via ON CONFLICT / WHERE NOT EXISTS)
-- ============================================================================

INSERT INTO public.resort_settings (
  resort_name, tagline, contact_email, contact_phone, address,
  check_in_time, check_out_time, down_payment_percentage, tax_percentage,
  cancellation_hours_notice, currency
)
SELECT
  'Azure Cove Resort & Sanctuary',
  'Coastal Serenity & Bespoke Hospitality',
  'concierge@azurecove.resort',
  '+63 917 555 0198',
  'Azure Cove Peninsula, El Nido, Palawan',
  '14:00',
  '12:00',
  30.00,
  12.00,
  24,
  'PHP'
WHERE NOT EXISTS (SELECT 1 FROM public.resort_settings);

-- Room Categories
INSERT INTO public.room_categories (name, slug, description, base_rate) VALUES
  ('Standard Room', 'standard-room', 'Cozy coastal-inspired sanctuary with garden views.', 4500.00),
  ('Deluxe Room', 'deluxe-room', 'Elevated balcony views with artisan furnishings.', 6800.00),
  ('Family Room', 'family-room', 'Spacious dual-bed layout designed for families.', 9500.00),
  ('Executive Suite', 'executive-suite', 'Expansive living lounge and panoramic ocean deck.', 13500.00),
  ('VIP Room', 'vip-room', 'Bespoke concierge service and private plunge terrace.', 17500.00),
  ('Private Villa', 'private-villa', 'Standalone beachfront villa with private infinity pool.', 24000.00),
  ('Cottages', 'cottages', 'Thatched coastal cottages steps away from the cove.', 5800.00)
ON CONFLICT (slug) DO NOTHING;

-- Rooms
INSERT INTO public.rooms (category_id, name, room_number, description, capacity, rate_per_night, amenities, images, status)
SELECT c.id, v.name, v.room_number, v.description, v.capacity, v.rate_per_night, v.amenities, v.images, 'available'::public.availability_status
FROM (VALUES
  ('standard-room', 'Coral Garden Standard 101', '101', 'Serene garden-facing retreat with rain shower, smart climate control, and organic linen bedding.', 2, 4500.00, ARRAY['King Bed', 'High-Speed Wi-Fi', 'Rain Shower', 'Smart TV', 'Coffee Bar'], ARRAY['https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=80']),
  ('deluxe-room', 'Ocean Breeze Deluxe 201', '201', 'Private sunset balcony overlooking the turquoise lagoon with bespoke teak accents.', 3, 6800.00, ARRAY['Ocean Balcony', 'King Bed', 'Mini Bar', 'Soaking Tub', 'Wi-Fi 6'], ARRAY['https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80']),
  ('family-room', 'Lagoon Family Suite 205', '205', 'Two plush queen beds, separate lounge area, and direct pool-deck access for families.', 5, 9500.00, ARRAY['2 Queen Beds', 'Pool Access', 'Dining Nook', 'Smart TV', 'Bathtub'], ARRAY['https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80']),
  ('executive-suite', 'Horizon Executive Suite 301', '301', 'Corner panoramic suite with wrap-around glass terrace, espresso station, and lounge bar.', 4, 13500.00, ARRAY['Panoramic Terrace', 'Living Lounge', 'Espresso Machine', 'Butler Call', 'Deep Tub'], ARRAY['https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1200&q=80']),
  ('private-villa', 'Azure Sanctuary Private Villa V1', 'V1', 'Secluded beachfront residence with private heated infinity plunge pool and dining pavilion.', 6, 24000.00, ARRAY['Private Plunge Pool', 'Beachfront Deck', 'Outdoor Shower', 'Dedicated Host', 'Kitchenette'], ARRAY['https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1200&q=80']),
  ('cottages', 'Palm Cove Cottage C3', 'C3', 'Artisan bamboo-and-stone cottage nestled beneath coconut palms with hammock porch.', 3, 5800.00, ARRAY['Hammock Porch', 'Queen Bed', 'Garden Shower', 'Wi-Fi', 'Breakfast Included'], ARRAY['https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=80'])
) AS v(slug, name, room_number, description, capacity, rate_per_night, amenities, images)
JOIN public.room_categories c ON c.slug = v.slug
ON CONFLICT (room_number) DO NOTHING;

-- Swimming Pools
INSERT INTO public.swimming_pools (name, pool_type, description, capacity, operating_hours, hourly_rate, day_pass_rate, images, status)
SELECT v.name, v.pool_type, v.description, v.capacity, v.operating_hours, v.hourly_rate, v.day_pass_rate, v.images, 'available'::public.availability_status
FROM (VALUES
  ('Horizon Edge Infinity Pool', 'infinity', 'Heated oceanfront infinity pool with submerged sun loungers and poolside cabanas.', 45, '06:00 AM - 10:00 PM', 450.00, 1200.00, ARRAY['https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=1200&q=80']),
  ('Emerald Sanctuary Private Pool', 'private', 'Bookable private tropical plunge sanctuary surrounded by limestone palms.', 12, '07:00 AM - 09:00 PM', 1800.00, 5500.00, ARRAY['https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=1200&q=80']),
  ('Lagoon Splash & Kiddie Pool', 'kiddie', 'Shallow zero-entry lagoon pool with shaded cabanas for young guests and families.', 30, '07:00 AM - 07:00 PM', 300.00, 800.00, ARRAY['https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80'])
) AS v(name, pool_type, description, capacity, operating_hours, hourly_rate, day_pass_rate, images)
WHERE NOT EXISTS (SELECT 1 FROM public.swimming_pools p WHERE p.name = v.name);

-- Resort Facilities
INSERT INTO public.facilities (name, category, description, capacity, operating_hours, rate, rate_unit, images, status)
SELECT v.name, v.category, v.description, v.capacity, v.operating_hours, v.rate, v.rate_unit, v.images, 'available'::public.availability_status
FROM (VALUES
  ('Tides Wellness Spa Pavilion', 'Wellness', 'Overwater treatment suites offering Filipino hilot massage, aromatherapy, and steam.', 8, '09:00 AM - 09:00 PM', 2800.00, 'per_session', ARRAY['https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=1200&q=80']),
  ('Azure Kayak & Paddleboard Cove', 'Water Sports', 'Guided lagoon kayaking, crystal paddleboards, and reef snorkeling gear rental.', 16, '06:30 AM - 05:30 PM', 950.00, 'per_hour', ARRAY['https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80']),
  ('Coastal Tennis & Padel Court', 'Sports', 'Floodlit seaside padel and tennis courts with complimentary rackets and chilled towels.', 8, '06:00 AM - 10:00 PM', 1200.00, 'per_hour', ARRAY['https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=1200&q=80'])
) AS v(name, category, description, capacity, operating_hours, rate, rate_unit, images)
WHERE NOT EXISTS (SELECT 1 FROM public.facilities f WHERE f.name = v.name);

-- Event Venues
INSERT INTO public.event_venues (name, description, max_capacity, base_rate, amenities, available_event_types, images, status)
SELECT v.name, v.description, v.max_capacity, v.base_rate, v.amenities, v.available_event_types, v.images, 'available'::public.availability_status
FROM (VALUES
  ('Grand Oceanfront Glass Pavilion', 'Floor-to-ceiling glass banquet hall opening directly onto the sunset shoreline.', 220, 48000.00, ARRAY['4K LED Wall', 'Concert Audio', 'Bridal Suite', 'Ocean Terrace', 'Banquet Kitchen'], ARRAY['Weddings', 'Debut Celebrations', 'Corporate Events', 'Anniversaries'], ARRAY['https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1200&q=80']),
  ('Coral Reef Executive Boardroom', 'Acoustic-treated executive conference venue with dual displays and coffee terrace.', 45, 16500.00, ARRAY['Dual 85" Displays', 'Fiber Wi-Fi', 'Video Conferencing', 'Podium & Mics'], ARRAY['Corporate Events', 'Seminars'], ARRAY['https://images.unsplash.com/photo-1431540015161-0bf868a2d407?auto=format&fit=crop&w=1200&q=80']),
  ('Starlight Palm Garden Lawn', 'Open-air beachfront lawn illuminated by festoon lanterns for intimate gatherings.', 140, 28000.00, ARRAY['Festoon Lighting', 'Acoustic Stage', 'Gazebo Altar', 'Bar Counter'], ARRAY['Weddings', 'Birthdays', 'Family Gatherings', 'Anniversaries'], ARRAY['https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=1200&q=80'])
) AS v(name, description, max_capacity, base_rate, amenities, available_event_types, images)
WHERE NOT EXISTS (SELECT 1 FROM public.event_venues e WHERE e.name = v.name);

-- Resort Services
INSERT INTO public.resort_services (name, category, description, price, unit_label, is_active)
SELECT v.name, v.category, v.description, v.price, v.unit_label, TRUE
FROM (VALUES
  ('Gourmet Coastal Buffet Catering', 'Catering', 'Three-course tropical seafood and artisan grill spread per event or group.', 18500.00, 'per group'),
  ('Sunset Romantic Floral Styling', 'Decorations', 'Bespoke tropical floral arches, candles, and beachfront table scaping.', 8500.00, 'per setup'),
  ('Drone & Cinema Videography', 'Videography', 'Full-day 4K aerial and highlight film capture by resident media team.', 15000.00, 'per day'),
  ('Editorial Event Photography', 'Photography', 'Dedicated photographer delivering 200+ color-graded high-res frames.', 11000.00, 'per day'),
  ('Island Hopping Private Speedboat', 'Outdoor Activities', 'Half-day guided lagoon tour with snorkeling gear and picnic hamper.', 9500.00, 'per trip'),
  ('Airport Private SUV Transfer', 'Hospitality', 'Chauffeured round-trip transfer with cold towels and refreshments.', 2500.00, 'round trip')
) AS v(name, category, description, price, unit_label)
WHERE NOT EXISTS (SELECT 1 FROM public.resort_services s WHERE s.name = v.name);

-- Resort Packages
INSERT INTO public.resort_packages (name, package_type, description, price, guest_capacity, duration_label, included_services, included_facilities, images, is_available)
SELECT v.name, v.package_type, v.description, v.price, v.guest_capacity, v.duration_label, v.included_services, v.included_facilities, v.images, TRUE
FROM (VALUES
  ('Azure Cove Day Tour Escape', 'Day Tour Package', 'Full-day infinity pool pass, welcome tropical mocktail, and coastal lunch platter.', 2400.00, 2, '8 Hours', ARRAY['Welcome Drink', 'Coastal Lunch'], ARRAY['Horizon Edge Infinity Pool', 'Beachfront Loungers'], ARRAY['https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80']),
  ('Romantic Sunset Couple Retreat', 'Couple Package', 'Overnight ocean balcony stay, couples hilot spa ritual, and candlelit beach dinner.', 16500.00, 2, '2 Days / 1 Night', ARRAY['Couples Spa', 'Candlelit Dinner', 'Breakfast'], ARRAY['Horizon Edge Infinity Pool', 'Tides Wellness Spa Pavilion'], ARRAY['https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?auto=format&fit=crop&w=1200&q=80']),
  ('Barkada & Family Lagoon Getaway', 'Barkada Package', 'Group cabana pass, kayak adventure, island barbecue feast, and private plunge access.', 14900.00, 8, '1 Full Day', ARRAY['Group BBQ Feast', 'Kayak Rental'], ARRAY['Emerald Sanctuary Private Pool', 'Azure Kayak & Paddleboard Cove'], ARRAY['https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80']),
  ('Signature Peninsula Wedding Package', 'Wedding Package', 'Full-day Glass Pavilion exclusivity, floral styling, 100-guest banquet, and honeymoon villa.', 145000.00, 100, 'Full Event Day', ARRAY['Gourmet Coastal Buffet Catering', 'Sunset Romantic Floral Styling', 'Editorial Event Photography'], ARRAY['Grand Oceanfront Glass Pavilion', 'Starlight Palm Garden Lawn'], ARRAY['https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1200&q=80'])
) AS v(name, package_type, description, price, guest_capacity, duration_label, included_services, included_facilities, images)
WHERE NOT EXISTS (SELECT 1 FROM public.resort_packages p WHERE p.name = v.name);

-- Payment Methods
INSERT INTO public.payment_methods (name, code, account_name, account_number, instructions, is_active) VALUES
  ('GCash', 'gcash', 'Azure Cove Resort Inc.', '0917-555-0198', 'Send via GCash Express Send, enter your Reservation Code in the message field, and upload your receipt screenshot.', TRUE),
  ('BDO Bank Transfer', 'bank_bdo', 'Azure Cove Resort & Sanctuary Corp.', '0042-8190-4412', 'Transfer via InstaPay/PESONet to BDO Unibank and upload your validated transfer slip.', TRUE),
  ('Cash at Front Desk', 'cash', 'Resort Cashier', 'Front Desk', 'Pay at the Resort Front Desk within 24 hours of booking. Upload your temporary slip or enter CASH-DESK as reference.', TRUE)
ON CONFLICT (code) DO NOTHING;
