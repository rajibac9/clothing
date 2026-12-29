import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Globe, KeyRound, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { settingsApi } from "@/api/services/settings";
import { useTenant } from "@/app/providers/TenantProvider";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate } from "@/utils/format";
import type { Store } from "@/types/settings";

export function StoresPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [credentialsFor, setCredentialsFor] = useState<Store | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Store | null>(null);

  const { data: stores, isLoading } = useQuery({ queryKey: ["settings", "stores"], queryFn: settingsApi.stores.list });

  const create = useMutation({
    mutationFn: () => settingsApi.stores.create({ name, domain }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["settings", "stores"] });
      setCreating(false);
      setName("");
      setDomain("");
      push({ variant: "success", title: "Store connected" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add store", description: friendlyErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: () => settingsApi.stores.remove(deleteTarget!.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["settings", "stores"] });
      setDeleteTarget(null);
      push({ variant: "success", title: "Store removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove store", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardHeader
        title="Connected Stores"
        description="Each website connected to this business."
        action={
          <Can code={PERMISSIONS.store.create}>
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> Connect Store
            </Button>
          </Can>
        }
      />
      <CardBody>
        {isLoading ? null : !stores || stores.length === 0 ? (
          <EmptyState
            icon={Globe}
            title="No stores connected"
            description="Connect a website to start publishing products and syncing orders."
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {stores.map((store) => (
              <li key={store.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{store.name}</p>
                  <p className="text-xs text-slate-500">{store.domain}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge status={store.is_active ? "success" : "neutral"}>{store.is_active ? "Active" : "Inactive"}</Badge>
                  <Button size="sm" variant="outline" onClick={() => setCredentialsFor(store)}>
                    <KeyRound className="h-3.5 w-3.5" /> API Keys
                  </Button>
                  <Can code={PERMISSIONS.store.delete}>
                    <button aria-label="Remove" title="Remove" type="button" onClick={() => setDeleteTarget(store)} className="rounded p-1.5 text-slate-400 hover:bg-danger-50 hover:text-danger-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </Can>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBody>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Connect a Store"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button loading={create.isPending} disabled={!name || !domain} onClick={() => create.mutate()}>
              Connect
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {create.isError && <Alert variant="danger">{friendlyErrorMessage(create.error)}</Alert>}
          <Input label="Store Name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Fancy Store" />
          <Input label="Domain" required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="fancystore.com" />
        </div>
      </Modal>

      {credentialsFor && <StoreCredentialsModal store={credentialsFor} onClose={() => setCredentialsFor(null)} />}

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Remove ${deleteTarget?.name}?`}
        description="This disconnects the store. Products already published there are not deleted from the website."
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setDeleteTarget(null)}
      />
    </Card>
  );
}

function StoreCredentialsModal({ store, onClose }: { store: Store; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();
  const [revealed, setRevealed] = useState<string | null>(null);

  const { data: credentials } = useQuery({
    queryKey: ["settings", "stores", store.id, "credentials"],
    queryFn: () => settingsApi.stores.listCredentials(store.id),
  });

  const create = useMutation({
    mutationFn: () => settingsApi.stores.createCredential(store.id),
    onSuccess: (cred) => {
      void queryClient.invalidateQueries({ queryKey: ["settings", "stores", store.id, "credentials"] });
      // The website's STORE_CREDENTIALS_MAP entry: the secret alone lacks the key id and the shop.
      setRevealed(cred.secret ? JSON.stringify({ [store.domain]: { key: `${cred.key_id}:${cred.secret}`, tenant: tenant?.id } }) : null);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create key", description: friendlyErrorMessage(err) }),
  });

  const revoke = useMutation({
    mutationFn: (credentialId: string) => settingsApi.stores.revokeCredential(store.id, credentialId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["settings", "stores", store.id, "credentials"] });
      push({ variant: "success", title: "Key revoked" });
    },
  });

  return (
    <Modal open onClose={onClose} title={`API Keys -- ${store.name}`} size="lg">
      <div className="flex flex-col gap-4">
        {revealed && (
          <Alert variant="warning" title="Copy this now. It won't be shown again.">
            <p>Put it in the website's STORE_CREDENTIALS_MAP setting.</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-slate-900 px-2 py-1 text-xs text-on-fill">{revealed}</code>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(revealed)}
                className="text-slate-500 hover:text-slate-700"
                aria-label="Copy the key"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </Alert>
        )}

        <div className="flex justify-end">
          <Can code={PERMISSIONS.storeCredential.create}>
            <Button size="sm" loading={create.isPending} onClick={() => create.mutate()}>
              <Plus className="h-4 w-4" /> Generate New Key
            </Button>
          </Can>
        </div>

        {!credentials || credentials.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">No API keys yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {credentials.map((cred) => (
              <li key={cred.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <p className="font-mono text-slate-800">{cred.key_id}</p>
                  <p className="text-xs text-slate-400">
                    Created {formatDate(cred.created_at)}
                    {cred.revoked_at && ` -- Revoked ${formatDate(cred.revoked_at)}`}
                  </p>
                </div>
                {cred.is_active ? (
                  <Can code={PERMISSIONS.storeCredential.manage}>
                    <Button size="sm" variant="outline" onClick={() => revoke.mutate(cred.id)}>
                      Revoke
                    </Button>
                  </Can>
                ) : (
                  <Badge status="neutral">Revoked</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
