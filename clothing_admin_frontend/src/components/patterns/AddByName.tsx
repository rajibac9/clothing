import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";

interface AddByNameProps {
  title: string;
  placeholder: string;
  /** Asks for a second, longer line about it. */
  about?: string;
  save: (name: string, about: string) => Promise<unknown>;
  onClose: () => void;
  onAdded: () => void;
}

/** A group, a category, a payee: things that need nothing but a name. */
export function AddByName({ title, placeholder, about, save, onClose, onAdded }: AddByNameProps) {
  const { push } = useToast();
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const saving = useMutation({
    mutationFn: () => save(name.trim(), text.trim()),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: `${name.trim()} added` });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add it", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim()} loading={saving.isPending} onClick={() => saving.mutate()}>
            Add
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && !saving.isPending) saving.mutate();
        }}
      >
        <Input label="Name" required autoFocus placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} />
        {about && <Textarea label={about} value={text} onChange={(e) => setText(e.target.value)} />}
      </form>
    </Modal>
  );
}
