"use client";

import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { useRouter } from "@/i18n/navigation";
import { idle } from "@/lib/action-state";
import { deleteCollection, saveCollection, setInCollection } from "./actions";
import { useLibrary } from "./library-provider";

function NameForm({ id, name, submit, onSaved }: { id?: string; name?: string; submit: string; onSaved: (id: string) => void }) {
  const t = useTranslations();
  const [state, action] = useActionState(async (previous: typeof idle, form: FormData) => {
    const result = await saveCollection(previous, form);
    if (result.id) onSaved(result.id);
    return result;
  }, idle);
  const error = state.fieldErrors?.name;
  return (
    <form action={action} className="space-y-5" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      <TextField
        label={t("collections.name")}
        name="name"
        maxLength={60}
        autoFocus
        placeholder={t("collections.namePlaceholder")}
        defaultValue={state.values?.name ?? name}
        error={error && t(`errors.${error}`)}
      />
      {state.formError && <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>}
      <SubmitButton className="w-full">{submit}</SubmitButton>
    </form>
  );
}

export function NewCollectionButton() {
  const t = useTranslations("collections");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => setOpen(true)}><Plus className="size-4" aria-hidden="true" />{t("create")}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("create")}>
        <NameForm submit={t("createSubmit")} onSaved={(id) => router.push(`/collections/${id}`)} />
      </Dialog>
    </>
  );
}

export function CollectionControls({ id, name }: { id: string; name: string }) {
  const t = useTranslations();
  const router = useRouter();
  const { notify, refreshLists } = useLibrary();
  const [open, setOpen] = useState<"rename" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const close = () => setOpen(null);

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    const stored = await deleteCollection(id).catch(() => false);
    setDeleting(false);
    if (!stored) return notify(t("errors.generic"));
    notify(t("collections.deleted", { name: `\u2068${name}\u2069` }));
    router.replace("/collections");
  }

  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="secondary" aria-haspopup="dialog" onClick={() => setOpen("rename")}>{t("collections.rename")}</Button>
      <Button variant="danger" aria-haspopup="dialog" onClick={() => setOpen("delete")}>{t("collections.delete")}</Button>
      <Dialog open={open === "rename"} onClose={close} title={t("collections.rename")}>
        <NameForm
          id={id}
          name={name}
          submit={t("collections.renameSubmit")}
          onSaved={() => {
            close();
            refreshLists();
          }}
        />
      </Dialog>
      <Dialog open={open === "delete"} onClose={close} title={t("collections.deleteTitle", { name: `\u2068${name}\u2069` })}>
        <p className="text-text-muted">{t("collections.deleteText")}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="secondary" autoFocus onClick={close}>{t("common.cancel")}</Button>
          <Button variant="danger" aria-disabled={deleting} onClick={remove}>{t("collections.delete")}</Button>
        </div>
      </Dialog>
    </div>
  );
}

/** Takes a product out of one collection. It stays in Saved. */
export function UnfileButton({ collectionId, product }: { collectionId: string; product: { id: string; title: string } }) {
  const t = useTranslations();
  const { notify, refreshLists } = useLibrary();
  const [pending, setPending] = useState(false);

  async function change(include: boolean) {
    if (pending) return;
    setPending(true);
    const stored = await setInCollection(collectionId, product.id, include).catch(() => false);
    setPending(false);
    if (!stored) return notify(t("library.failed"));
    if (include) notify(t("library.restored"));
    else notify(t("collections.unfiled"), { label: t("library.undo"), run: () => void change(true) });
    refreshLists();
  }

  return (
    <button
      type="button"
      aria-label={t("collections.unfileLabel", { product: product.title })}
      aria-disabled={pending}
      onClick={() => change(false)}
      title={t("collections.unfile")}
      className="grid size-11 place-items-center rounded-md bg-background text-text-muted transition-colors hover:bg-surface-muted hover:text-text aria-disabled:opacity-55"
    >
      <X className="size-5" aria-hidden="true" />
    </button>
  );
}
