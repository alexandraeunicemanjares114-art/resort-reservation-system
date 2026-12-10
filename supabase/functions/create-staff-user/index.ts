// Supabase Edge Function: create-staff-user
// Allows an authenticated Business Owner to provision a Staff account in Supabase Auth
// without exposing SUPABASE_SERVICE_ROLE_KEY to the frontend.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      throw new Error('Missing Supabase environment variables in Edge Function')
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: callerData, error: callerErr } = await callerClient.auth.getUser()
    if (callerErr || !callerData.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    const { data: roleRow } = await adminClient
      .from('user_roles')
      .select('role')
      .eq('user_id', callerData.user.id)
      .single()

    if (roleRow?.role !== 'owner') {
      return new Response(JSON.stringify({ error: 'Forbidden: Only Business Owner can provision staff' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json()
    const {
      email,
      password,
      full_name,
      phone,
      department = 'Front Desk',
      position = 'Resort Associate',
      permissions = {},
    } = body

    if (!email || !password || !full_name) {
      return new Response(JSON.stringify({ error: 'email, password, and full_name are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, phone },
    })

    if (createErr || !created.user) {
      return new Response(JSON.stringify({ error: createErr?.message ?? 'Failed to create staff auth user' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const staffId = created.user.id
    const employeeCode = `STF-${Date.now().toString().slice(-6)}`

    await adminClient.from('profiles').update({ full_name, phone }).eq('id', staffId)
    await adminClient.from('user_roles').upsert({ user_id: staffId, role: 'staff' }, { onConflict: 'user_id' })
    await adminClient.from('staff_profiles').insert({
      user_id: staffId,
      employee_code: employeeCode,
      department,
      position,
      is_active: true,
    })
    await adminClient.from('staff_permissions').insert({
      staff_user_id: staffId,
      can_create_reservations: permissions.can_create_reservations ?? true,
      can_verify_payments: permissions.can_verify_payments ?? true,
      can_manage_checkin_checkout: permissions.can_manage_checkin_checkout ?? true,
      can_edit_prices: permissions.can_edit_prices ?? false,
      can_manage_inquiries: permissions.can_manage_inquiries ?? true,
      can_record_maintenance: permissions.can_record_maintenance ?? true,
    })
    await adminClient.from('activity_logs').insert({
      actor_id: callerData.user.id,
      actor_role: 'owner',
      action: 'staff_created',
      entity_type: 'staff_profiles',
      entity_id: staffId,
      details: { email, department, position, employee_code: employeeCode },
    })

    return new Response(JSON.stringify({ user_id: staffId, employee_code: employeeCode }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
