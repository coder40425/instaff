
import { FormEvent, useState } from 'react';
import { isAxiosError } from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import AdminLayout from '../../layouts/AdminLayout';
import { Button } from '../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { adminService } from '../../services/api';
import type { MiniAdminAccount } from '../../types';

const errorMessage = (error: unknown) =>
  isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message || 'Please try again.'
    : 'Please try again.';

export default function MiniAdminManagement() {
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [territoryIds, setTerritoryIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTerritoryIds, setEditingTerritoryIds] = useState<string[]>([]);

  const accounts = useQuery({
    queryKey: ['admin-mini-admins'],
    queryFn: adminService.getMiniAdmins,
  });

  const territories = useQuery({
    queryKey: ['admin-mini-admin-territories'],
    queryFn: adminService.getMiniAdminTerritories,
  });

  const refreshAccounts = () =>
    queryClient.invalidateQueries({ queryKey: ['admin-mini-admins'] });

  const activeTerritories = (territories.data ?? []).filter(
    (territory) => territory.isActive
  );

  const createMutation = useMutation({
    mutationFn: adminService.createMiniAdmin,
    onSuccess: () => {
      toast.success('Mini Admin invitation sent.');
      setName('');
      setPhone('');
      setEmail('');
      setTerritoryIds([]);
      void refreshAccounts();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ids }: { id: string; ids: string[] }) =>
      adminService.updateMiniAdminTerritories(id, ids),
    onSuccess: () => {
      toast.success('Territory assignments updated.');
      setEditingId(null);
      void refreshAccounts();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const deactivateMutation = useMutation({
    mutationFn: adminService.deactivateMiniAdmin,
    onSuccess: () => {
      toast.success('Mini Admin account deactivated.');
      void refreshAccounts();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const toggleTerritory = (
    selected: string[],
    id: string,
    checked: boolean
  ) =>
    checked
      ? [...selected, id]
      : selected.filter((value) => value !== id);

  const submitCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!territoryIds.length) {
      toast.error('Assign at least one location.');
      return;
    }

    createMutation.mutate({
      name,
      phone,
      email,
      territoryIds,
    });
  };

  const startEditing = (account: MiniAdminAccount) => {
    setEditingId(account.id);
    setEditingTerritoryIds(
      account.territories.map((territory) => territory.id)
    );
  };

  const territoryPicker = (
    value: string[],
    onChange: (ids: string[]) => void,
    id: string,
    selectableTerritories: MiniAdminAccount['territories'],
    existingTerritories: MiniAdminAccount['territories'] = []
  ) => {
    const options = new Map(
      selectableTerritories.map((territory) => [
        territory.id,
        territory,
      ])
    );

    // Preserve already-assigned territories when editing an account.
    existingTerritories.forEach((territory) =>
      options.set(territory.id, territory)
    );

    return (
      <div
        id={id}
        className="max-h-56 space-y-2 overflow-y-auto rounded-md border p-3"
      >
        {[...options.values()].map((territory) => (
          <label
            key={territory.id}
            className="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 hover:bg-muted"
          >
            <input
              type="checkbox"
              checked={value.includes(territory.id)}
              onChange={(event) =>
                onChange(
                  toggleTerritory(
                    value,
                    territory.id,
                    event.target.checked
                  )
                )
              }
            />
            <span className="text-sm">
              {territory.city}, {territory.state}
              {territory.isActive === false ? ' (inactive)' : ''}
            </span>
          </label>
        ))}
      </div>
    );
  };

  return (
    <AdminLayout>
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <h1 className="text-3xl font-bold">Mini Admin accounts</h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Invite Mini Admins and assign one or more locations to each account.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Create a Mini Admin</CardTitle>
            <CardDescription>
              Available locations are collected automatically from existing
              application records. An invitation link will be emailed and
              expire after 24 hours.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={submitCreate} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="mini-admin-name">Name</Label>
                  <Input
                    id="mini-admin-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    minLength={2}
                    maxLength={120}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="mini-admin-phone">Phone</Label>
                  <Input
                    id="mini-admin-phone"
                    type="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    minLength={10}
                    maxLength={20}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="mini-admin-email">Email</Label>
                  <Input
                    id="mini-admin-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    maxLength={254}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Assign locations</Label>

                {territories.isLoading && (
                  <p className="text-sm text-neutral-500">
                    Loading available locations…
                  </p>
                )}

                {territories.isError && (
                  <p className="text-sm text-red-600">
                    Locations could not be loaded. Please refresh and try again.
                  </p>
                )}

                {!territories.isLoading &&
                  !territories.isError &&
                  activeTerritories.length > 0 &&
                  territoryPicker(
                    territoryIds,
                    setTerritoryIds,
                    'new-mini-admin-territories',
                    activeTerritories
                  )}

                {!territories.isLoading &&
                  !territories.isError &&
                  activeTerritories.length === 0 && (
                    <p className="text-sm text-amber-700">
                      No locations with both city and state data were found.
                    </p>
                  )}

                <p className="text-xs text-neutral-500">
                  Select as many locations as this Mini Admin should manage.
                </p>
              </div>

              <Button
                type="submit"
                disabled={
                  createMutation.isPending ||
                  territories.isLoading ||
                  territories.isError ||
                  !activeTerritories.length
                }
              >
                {createMutation.isPending
                  ? 'Sending invitation…'
                  : 'Create and send invitation'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <section className="space-y-3">
          <div>
            <h2 className="text-xl font-semibold">Existing Mini Admins</h2>
            <p className="text-sm text-neutral-500">
              Invitation links and password data are never shown here.
            </p>
          </div>

          {accounts.isLoading && (
            <Card>
              <CardContent className="py-8 text-center text-neutral-500">
                Loading accounts…
              </CardContent>
            </Card>
          )}

          {accounts.isError && (
            <Card>
              <CardContent className="py-8 text-center text-red-600">
                Accounts could not be loaded. Refresh and try again.
              </CardContent>
            </Card>
          )}

          {accounts.data?.length === 0 && (
            <Card>
              <CardContent className="py-8 text-center text-neutral-500">
                No Mini Admin accounts yet.
              </CardContent>
            </Card>
          )}

          {accounts.data?.map((account) => (
            <Card key={account.id}>
              <CardContent className="flex flex-col gap-4 py-5 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{account.name}</h3>
                    <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs dark:bg-neutral-800">
                      {account.status === 'INVITATION_PENDING'
                        ? 'Invitation pending'
                        : account.status === 'DEACTIVATED'
                          ? 'Deactivated'
                          : 'Active'}
                    </span>
                  </div>

                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    {account.email} · {account.phone}
                  </p>

                  {editingId === account.id ? (
                    <div className="max-w-xl space-y-3">
                      {territoryPicker(
                        editingTerritoryIds,
                        setEditingTerritoryIds,
                        `edit-territories-${account.id}`,
                        activeTerritories,
                        account.territories
                      )}

                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={
                            updateMutation.isPending ||
                            !editingTerritoryIds.length
                          }
                          onClick={() =>
                            updateMutation.mutate({
                              id: account.id,
                              ids: editingTerritoryIds,
                            })
                          }
                        >
                          Save assignments
                        </Button>

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {account.territories.map((territory) => (
                        <span
                          key={territory.id}
                          className="rounded-md bg-neutral-100 px-2.5 py-1 text-xs dark:bg-neutral-800"
                        >
                          {territory.city}, {territory.state}
                        </span>
                      ))}

                      {!account.territories.length && (
                        <span className="text-sm text-red-600">
                          No locations assigned
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {editingId !== account.id && (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => startEditing(account)}
                    >
                      Edit locations
                    </Button>

                    {account.status !== 'DEACTIVATED' && (
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={deactivateMutation.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Deactivate ${account.name}'s account? They will no longer be able to log in.`
                            )
                          ) {
                            deactivateMutation.mutate(account.id);
                          }
                        }}
                      >
                        Deactivate
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </section>
      </div>
    </AdminLayout>
  );
}
