'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useParentPortal } from '@/components/ParentPortalProvider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  CONSENT_CATALOG,
  type ChildAssentStatus,
  type ConsentType,
} from '@/lib/types';

export default function ParentConsentsPage() {
  const {
    childrenList,
    selectedChildId,
    setSelectedChildId,
    activeChild,
    refreshSession,
    updateChildConsentsLocal,
    updateChildAssentLocal,
    toast,
  } = useParentPortal();

  const [firstName, setFirstName] = useState('');
  const [ageYears, setAgeYears] = useState(5);
  const [relationship, setRelationship] = useState('Parent / Legal Guardian');
  const [communicationStyle, setCommunicationStyle] = useState('');
  const [sensoryPreferences, setSensoryPreferences] = useState('');
  const [supportGoals, setSupportGoals] = useState('');
  const [assentStatus, setAssentStatus] = useState<ChildAssentStatus>('parent_assisted_assent');
  const [savingChild, setSavingChild] = useState(false);

  async function handleAddChild(e: React.FormEvent) {
    e.preventDefault();
    setSavingChild(true);
    const res = await fetch('/api/children', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName,
        ageYears,
        relationship,
        communicationStyle,
        sensoryPreferences,
        supportGoals,
        assentStatus,
      }),
    });
    const data = await res.json();
    setSavingChild(false);
    if (res.ok) {
      setFirstName('');
      setCommunicationStyle('');
      setSensoryPreferences('');
      setSupportGoals('');
      await refreshSession();
      setSelectedChildId(data.child.id);
      toast(`Added ${data.child.first_name}`);
    } else {
      toast(data.error || 'Could not save child.', 'error');
    }
  }

  async function toggleConsent(childId: string, consentType: ConsentType, nextGranted: boolean) {
    if (!activeChild) return;
    const prev = { ...activeChild.consents };
    // Instant optimistic switch update
    updateChildConsentsLocal(childId, { ...prev, [consentType]: nextGranted });

    const res = await fetch(`/api/children/${childId}/consents`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consentType, granted: nextGranted }),
    });
    const data = await res.json();
    if (res.ok) {
      updateChildConsentsLocal(childId, data.consents);
      toast(`${consentType.replace('_', ' ')} ${nextGranted ? 'enabled' : 'withdrawn'}`);
    } else {
      updateChildConsentsLocal(childId, prev);
      toast('Failed to update consent', 'error');
    }
  }

  async function updateChildAssent(childId: string, nextAssent: ChildAssentStatus) {
    updateChildAssentLocal(childId, nextAssent);
    const res = await fetch(`/api/children/${childId}/assent`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assentStatus: nextAssent }),
    });
    if (res.ok) toast('Child assent updated');
  }

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Child & Consents</h1>
          <p className="text-sm text-muted-foreground">Manage child profile, participation assent, and feature permissions.</p>
        </div>
        {childrenList.length > 0 && (
          <Select value={selectedChildId} onChange={(e) => setSelectedChildId(e.target.value)} className="w-48">
            {childrenList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.first_name} ({c.age_years}y)
              </option>
            ))}
          </Select>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle>Granular Permissions</CardTitle>
              <CardDescription>Changes apply immediately across the platform.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {activeChild ? (
                CONSENT_CATALOG.map((item) => {
                  const granted = Boolean(activeChild.consents[item.type]);
                  return (
                    <div
                      key={item.type}
                      className="flex items-center justify-between gap-4 rounded-lg border border-border p-3 transition-colors hover:bg-muted/30"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold">{item.label}</span>
                          <Badge variant={granted ? 'success' : 'secondary'}>{item.controlsFeature}</Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">{item.description}</p>
                      </div>
                      <Switch
                        checked={granted}
                        aria-label={item.label}
                        onCheckedChange={(v) => toggleConsent(activeChild.id, item.type, v)}
                      />
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-muted-foreground">Add a child profile to manage consents.</p>
              )}
            </CardContent>
          </Card>

          {activeChild && (
            <Card>
              <CardHeader>
                <CardTitle>Child Assent</CardTitle>
                <CardDescription>Age-appropriate participation preference.</CardDescription>
              </CardHeader>
              <CardContent>
                <Select
                  value={activeChild.assent_status}
                  onChange={(e) => updateChildAssent(activeChild.id, e.target.value as ChildAssentStatus)}
                >
                  <option value="explained_and_assented">Explained & child assented</option>
                  <option value="parent_assisted_assent">Parent-assisted visual explanation</option>
                  <option value="too_young_guardian_only">Early childhood (guardian only)</option>
                </Select>
              </CardContent>
            </Card>
          )}
        </div>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Add Child Profile</CardTitle>
            <CardDescription>Minimal details needed for coaching.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddChild} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>First name</Label>
                  <Input required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Age</Label>
                  <Input
                    type="number"
                    min={1}
                    max={18}
                    required
                    value={ageYears}
                    onChange={(e) => setAgeYears(Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Relationship</Label>
                <Input required value={relationship} onChange={(e) => setRelationship(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Child assent</Label>
                <Select value={assentStatus} onChange={(e) => setAssentStatus(e.target.value as ChildAssentStatus)}>
                  <option value="explained_and_assented">Explained & child assented</option>
                  <option value="parent_assisted_assent">Parent-assisted visual</option>
                  <option value="too_young_guardian_only">Guardian only</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Communication style</Label>
                <Input required value={communicationStyle} onChange={(e) => setCommunicationStyle(e.target.value)} placeholder="e.g. PECS cards, gestures" />
              </div>
              <div className="space-y-1">
                <Label>Sensory preferences</Label>
                <Input required value={sensoryPreferences} onChange={(e) => setSensoryPreferences(e.target.value)} placeholder="e.g. Soft lighting, low volume" />
              </div>
              <div className="space-y-1">
                <Label>Support goals</Label>
                <Textarea required rows={2} value={supportGoals} onChange={(e) => setSupportGoals(e.target.value)} />
              </div>
              <Button type="submit" disabled={savingChild} className="w-full">
                {savingChild && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {savingChild ? 'Saving…' : 'Save Child Profile'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
