import { useState } from 'react'
import { toast } from 'sonner'
import { BedDouble, Edit3, Package, PartyPopper, Plus, Sparkles, Trash2, Upload, Waves } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { ResortCatalog } from '@/services/resortService'
import type { AvailabilityStatus } from '@/types/database'
import { formatCurrency } from '@/lib/utils'
import { AvailabilityBadge } from '@/lib/statusBadges'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type CatalogSection = 'rooms' | 'pools' | 'facilities' | 'venues' | 'packages' | 'services'

interface EditorState {
  section: CatalogSection
  id?: string
  name: string
  description: string
  price: string
  capacity: string
  secondaryText: string
  tertiaryText: string
  status: AvailabilityStatus
  imageUrl: string
  categoryId: string
  isActive: boolean
}

export function OwnerCatalogManager({
  catalog,
  onRefresh,
}: {
  catalog: ResortCatalog
  onRefresh: () => Promise<void>
}) {
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{
    table: string
    id: string
    name: string
  } | null>(null)

  const [catName, setCatName] = useState('')
  const [catRate, setCatRate] = useState('5000')

  const openNew = (section: CatalogSection) => {
    setEditor({
      section,
      name: '',
      description: '',
      price: '5000',
      capacity: '4',
      secondaryText: section === 'rooms' ? 'Wi-Fi, King Bed, Ocean View' : '06:00 AM - 10:00 PM',
      tertiaryText: section === 'packages' ? 'Day Tour Package' : '101',
      status: 'available',
      imageUrl: '',
      categoryId: catalog.categories[0]?.id ?? '',
      isActive: true,
    })
  }

  const handleUploadImage = async (file: File) => {
    if (!editor) return
    setUploading(true)
    try {
      const path = `${editor.section}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
      const { error } = await supabase.storage.from('resort-media').upload(path, file, {
        contentType: file.type,
      })
      if (error) throw error
      const { data } = supabase.storage.from('resort-media').getPublicUrl(path)
      setEditor({ ...editor, imageUrl: data.publicUrl })
      toast.success('Photo uploaded to resort media storage.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async () => {
    if (!editor || !editor.name.trim()) {
      toast.error('Name is required.')
      return
    }
    setSaving(true)
    try {
      const images = editor.imageUrl.trim() ? [editor.imageUrl.trim()] : []
      const numPrice = Number(editor.price) || 0
      const numCap = Math.max(1, Number(editor.capacity) || 1)
      const listFromCsv = editor.secondaryText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      if (editor.section === 'rooms') {
        const payload = {
          category_id: editor.categoryId || null,
          name: editor.name.trim(),
          room_number: editor.tertiaryText.trim() || null,
          description: editor.description.trim(),
          capacity: numCap,
          rate_per_night: numPrice,
          amenities: listFromCsv,
          images,
          status: editor.status,
        }
        const { error } = editor.id
          ? await supabase.from('rooms').update(payload).eq('id', editor.id)
          : await supabase.from('rooms').insert(payload)
        if (error) throw error
      } else if (editor.section === 'pools') {
        const payload = {
          name: editor.name.trim(),
          pool_type: (editor.tertiaryText as 'public' | 'private' | 'infinity' | 'kiddie') || 'infinity',
          description: editor.description.trim(),
          capacity: numCap,
          operating_hours: editor.secondaryText.trim() || '06:00 AM - 10:00 PM',
          day_pass_rate: numPrice,
          hourly_rate: Math.round(numPrice / 3),
          images,
          status: editor.status,
        }
        const { error } = editor.id
          ? await supabase.from('swimming_pools').update(payload).eq('id', editor.id)
          : await supabase.from('swimming_pools').insert(payload)
        if (error) throw error
      } else if (editor.section === 'facilities') {
        const payload = {
          name: editor.name.trim(),
          category: editor.tertiaryText.trim() || 'Recreation',
          description: editor.description.trim(),
          capacity: numCap,
          operating_hours: editor.secondaryText.trim() || '07:00 AM - 09:00 PM',
          rate: numPrice,
          images,
          status: editor.status,
        }
        const { error } = editor.id
          ? await supabase.from('facilities').update(payload).eq('id', editor.id)
          : await supabase.from('facilities').insert(payload)
        if (error) throw error
      } else if (editor.section === 'venues') {
        const payload = {
          name: editor.name.trim(),
          description: editor.description.trim(),
          max_capacity: numCap,
          base_rate: numPrice,
          amenities: listFromCsv,
          available_event_types: editor.tertiaryText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          images,
          status: editor.status,
        }
        const { error } = editor.id
          ? await supabase.from('event_venues').update(payload).eq('id', editor.id)
          : await supabase.from('event_venues').insert(payload)
        if (error) throw error
      } else if (editor.section === 'packages') {
        const payload = {
          name: editor.name.trim(),
          package_type: editor.tertiaryText.trim() || 'Day Tour Package',
          description: editor.description.trim(),
          price: numPrice,
          guest_capacity: numCap,
          included_services: listFromCsv,
          images,
          is_available: editor.isActive,
        }
        const { error } = editor.id
          ? await supabase.from('resort_packages').update(payload).eq('id', editor.id)
          : await supabase.from('resort_packages').insert(payload)
        if (error) throw error
      } else if (editor.section === 'services') {
        const payload = {
          name: editor.name.trim(),
          category: editor.tertiaryText.trim() || 'Hospitality',
          description: editor.description.trim(),
          price: numPrice,
          unit_label: editor.secondaryText.trim() || 'per booking',
          is_active: editor.isActive,
        }
        const { error } = editor.id
          ? await supabase.from('resort_services').update(payload).eq('id', editor.id)
          : await supabase.from('resort_services').insert(payload)
        if (error) throw error
      }

      toast.success('Resort catalog updated.')
      setEditor(null)
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    const { error } = await supabase.from(deleteTarget.table).delete().eq('id', deleteTarget.id)
    if (error) toast.error(error.message)
    else {
      toast.success(`${deleteTarget.name} removed.`)
      setDeleteTarget(null)
      await onRefresh()
    }
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!catName.trim()) return
    const slug = catName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const { error } = await supabase.from('room_categories').insert({
      name: catName.trim(),
      slug,
      base_rate: Number(catRate) || 0,
    })
    if (error) toast.error(error.message)
    else {
      toast.success('Room category added.')
      setCatName('')
      await onRefresh()
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Resort Inventory &amp; Pricing</h1>
        <p className="text-sm text-muted-foreground">
          Manage accommodations, swimming pools, facilities, event halls, packages, and services.
        </p>
      </div>

      <Tabs defaultValue="rooms">
        <TabsList className="flex h-auto flex-wrap gap-1 rounded-2xl p-1.5">
          <TabsTrigger value="rooms">
            <BedDouble className="mr-1.5 h-3.5 w-3.5" /> Accommodations
          </TabsTrigger>
          <TabsTrigger value="pools">
            <Waves className="mr-1.5 h-3.5 w-3.5" /> Pools
          </TabsTrigger>
          <TabsTrigger value="facilities">
            <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Facilities
          </TabsTrigger>
          <TabsTrigger value="venues">
            <PartyPopper className="mr-1.5 h-3.5 w-3.5" /> Event Venues
          </TabsTrigger>
          <TabsTrigger value="packages">
            <Package className="mr-1.5 h-3.5 w-3.5" /> Packages &amp; Services
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rooms" className="space-y-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Accommodations</CardTitle>
                <CardDescription>Add, price, set maintenance, or upload room photos</CardDescription>
              </div>
              <Button onClick={() => openNew('rooms')}>
                <Plus className="h-4 w-4" /> Add Room
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {catalog.rooms.map((r) => (
                <div
                  key={r.id}
                  className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{r.name}</span>
                      <AvailabilityBadge status={r.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {r.room_categories?.name || 'Uncategorized'} • Cap {r.capacity} •{' '}
                      {formatCurrency(r.rate_per_night)}/night
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditor({
                          section: 'rooms',
                          id: r.id,
                          name: r.name,
                          description: r.description,
                          price: String(r.rate_per_night),
                          capacity: String(r.capacity),
                          secondaryText: r.amenities.join(', '),
                          tertiaryText: r.room_number || '',
                          status: r.status,
                          imageUrl: r.images[0] ?? '',
                          categoryId: r.category_id ?? '',
                          isActive: true,
                        })
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setDeleteTarget({ table: 'rooms', id: r.id, name: r.name })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Room Categories</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2">
                <Input
                  placeholder="New category name"
                  className="max-w-xs"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Base rate"
                  className="w-36"
                  value={catRate}
                  onChange={(e) => setCatRate(e.target.value)}
                />
                <Button type="submit" variant="outline">
                  Add Category
                </Button>
              </form>
              <div className="flex flex-wrap gap-2">
                {catalog.categories.map((c) => (
                  <div key={c.id} className="liquid-glass-pill gap-2">
                    <span>{c.name}</span>
                    <span className="text-xs text-muted-foreground">
                      ({formatCurrency(c.base_rate)})
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pools">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Swimming Pools</CardTitle>
              <Button onClick={() => openNew('pools')}>
                <Plus className="h-4 w-4" /> Add Pool
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {catalog.pools.map((p) => (
                <div
                  key={p.id}
                  className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{p.name}</span>
                      <AvailabilityBadge status={p.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.pool_type} • Cap {p.capacity} • Day pass {formatCurrency(p.day_pass_rate)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditor({
                          section: 'pools',
                          id: p.id,
                          name: p.name,
                          description: p.description,
                          price: String(p.day_pass_rate),
                          capacity: String(p.capacity),
                          secondaryText: p.operating_hours,
                          tertiaryText: p.pool_type,
                          status: p.status,
                          imageUrl: p.images[0] ?? '',
                          categoryId: '',
                          isActive: true,
                        })
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        setDeleteTarget({ table: 'swimming_pools', id: p.id, name: p.name })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="facilities">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Resort Facilities</CardTitle>
              <Button onClick={() => openNew('facilities')}>
                <Plus className="h-4 w-4" /> Add Facility
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {catalog.facilities.map((f) => (
                <div
                  key={f.id}
                  className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{f.name}</span>
                      <AvailabilityBadge status={f.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {f.category} • Cap {f.capacity} • {formatCurrency(f.rate)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditor({
                          section: 'facilities',
                          id: f.id,
                          name: f.name,
                          description: f.description,
                          price: String(f.rate),
                          capacity: String(f.capacity),
                          secondaryText: f.operating_hours,
                          tertiaryText: f.category,
                          status: f.status,
                          imageUrl: f.images[0] ?? '',
                          categoryId: '',
                          isActive: true,
                        })
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        setDeleteTarget({ table: 'facilities', id: f.id, name: f.name })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="venues">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Event Halls &amp; Function Rooms</CardTitle>
              <Button onClick={() => openNew('venues')}>
                <Plus className="h-4 w-4" /> Add Venue
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {catalog.venues.map((v) => (
                <div
                  key={v.id}
                  className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{v.name}</span>
                      <AvailabilityBadge status={v.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Max {v.max_capacity} guests • Base {formatCurrency(v.base_rate)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditor({
                          section: 'venues',
                          id: v.id,
                          name: v.name,
                          description: v.description,
                          price: String(v.base_rate),
                          capacity: String(v.max_capacity),
                          secondaryText: v.amenities.join(', '),
                          tertiaryText: v.available_event_types.join(', '),
                          status: v.status,
                          imageUrl: v.images[0] ?? '',
                          categoryId: '',
                          isActive: true,
                        })
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        setDeleteTarget({ table: 'event_venues', id: v.id, name: v.name })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="packages" className="space-y-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Resort Packages</CardTitle>
              <Button onClick={() => openNew('packages')}>
                <Plus className="h-4 w-4" /> Add Package
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {catalog.packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <p className="font-semibold">{pkg.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {pkg.package_type} • {formatCurrency(pkg.price)} • Up to {pkg.guest_capacity}{' '}
                      guests
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditor({
                          section: 'packages',
                          id: pkg.id,
                          name: pkg.name,
                          description: pkg.description,
                          price: String(pkg.price),
                          capacity: String(pkg.guest_capacity),
                          secondaryText: pkg.included_services.join(', '),
                          tertiaryText: pkg.package_type,
                          status: 'available',
                          imageUrl: pkg.images[0] ?? '',
                          categoryId: '',
                          isActive: pkg.is_available,
                        })
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        setDeleteTarget({ table: 'resort_packages', id: pkg.id, name: pkg.name })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Additional Services</CardTitle>
              <Button onClick={() => openNew('services')}>
                <Plus className="h-4 w-4" /> Add Service
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {catalog.services.map((svc) => (
                <div
                  key={svc.id}
                  className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <p className="font-semibold">{svc.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {svc.category} • {formatCurrency(svc.price)} ({svc.unit_label})
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() =>
                      setDeleteTarget({ table: 'resort_services', id: svc.id, name: svc.name })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Universal Editor Modal */}
      <Dialog open={Boolean(editor)} onOpenChange={(o) => !o && setEditor(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="capitalize">
              {editor?.id ? 'Edit' : 'Add'} {editor?.section}
            </DialogTitle>
          </DialogHeader>
          {editor && (
            <div className="space-y-3 py-2">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input
                  value={editor.name}
                  onChange={(e) => setEditor({ ...editor, name: e.target.value })}
                />
              </div>

              {editor.section === 'rooms' && (
                <div className="space-y-1">
                  <Label>Room Category</Label>
                  <Select
                    value={editor.categoryId}
                    onValueChange={(v) => setEditor({ ...editor, categoryId: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      {catalog.categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Rate / Price</Label>
                  <Input
                    type="number"
                    value={editor.price}
                    onChange={(e) => setEditor({ ...editor, price: e.target.value })}
                  />
                </div>
                {editor.section !== 'services' && (
                  <div className="space-y-1">
                    <Label>Capacity</Label>
                    <Input
                      type="number"
                      value={editor.capacity}
                      onChange={(e) => setEditor({ ...editor, capacity: e.target.value })}
                    />
                  </div>
                )}
              </div>

              {['rooms', 'pools', 'facilities', 'venues'].includes(editor.section) && (
                <div className="space-y-1">
                  <Label>Status</Label>
                  <Select
                    value={editor.status}
                    onValueChange={(v) => setEditor({ ...editor, status: v as AvailabilityStatus })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="available">Available</SelectItem>
                      <SelectItem value="occupied">Occupied</SelectItem>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1">
                <Label>
                  {editor.section === 'rooms' || editor.section === 'venues'
                    ? 'Amenities (comma-separated)'
                    : editor.section === 'packages'
                    ? 'Included Services (comma-separated)'
                    : 'Operating Hours / Unit'}
                </Label>
                <Input
                  value={editor.secondaryText}
                  onChange={(e) => setEditor({ ...editor, secondaryText: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label>
                  {editor.section === 'rooms'
                    ? 'Room Number'
                    : editor.section === 'pools'
                    ? 'Pool Type (public | private | infinity | kiddie)'
                    : editor.section === 'venues'
                    ? 'Supported Event Types (comma-separated)'
                    : 'Category / Type'}
                </Label>
                <Input
                  value={editor.tertiaryText}
                  onChange={(e) => setEditor({ ...editor, tertiaryText: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label>Description</Label>
                <Textarea
                  value={editor.description}
                  onChange={(e) => setEditor({ ...editor, description: e.target.value })}
                />
              </div>

              {editor.section !== 'services' && (
                <div className="space-y-1.5">
                  <Label>Photograph URL or Upload</Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="https://..."
                      value={editor.imageUrl}
                      onChange={(e) => setEditor({ ...editor, imageUrl: e.target.value })}
                    />
                    <label className="liquid-glass-subtle flex cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-medium">
                      <Upload className="h-3.5 w-3.5" />
                      {uploading ? '...' : 'Upload'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => e.target.files?.[0] && handleUploadImage(e.target.files[0])}
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditor(null)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save Item'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Catalog Item"
        description={`Remove "${deleteTarget?.name}" from the resort catalog?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  )
}
