"use client";

import { useActionState, useEffect, useRef, startTransition } from "react";
import type { FormState } from "@/app/actions";

/**
 * Forma faqat muvaffaqiyatli saqlangandan keyin tozalanadi;
 * xato bo'lsa kiritilgan ma'lumotlar o'chib ketmaydi.
 * `action` sahifa JS yuklanmasidan oldin yuborilsa ham xavfsiz POST bo'lishi uchun.
 */
export function useActionForm(
  action: (s: FormState, fd: FormData) => Promise<FormState>,
  opts: { onSuccess?: () => void } = {},
) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const onSuccess = useRef(opts.onSuccess);
  useEffect(() => {
    onSuccess.current = opts.onSuccess;
  });

  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      onSuccess.current?.();
    }
  }, [state]);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  };

  return { state, pending, formProps: { ref, onSubmit, action: formAction } };
}
