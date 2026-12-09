"use client";

const fmt = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Summa maydoni: yozayotganda 1 000 000 ko'rinishida ajratadi. */
export function MoneyInput({
  id,
  name = "amount",
  defaultValue,
  placeholder = "0",
  className = "input tabular",
  required = true,
}: {
  id?: string;
  name?: string;
  defaultValue?: number;
  placeholder?: string;
  className?: string;
  required?: boolean;
}) {
  return (
    <input
      id={id}
      name={name}
      inputMode="numeric"
      autoComplete="off"
      required={required}
      placeholder={placeholder}
      defaultValue={defaultValue ? fmt(String(defaultValue)) : ""}
      onInput={(e) => {
        const el = e.currentTarget;
        el.value = fmt(el.value.replace(/[^\d]/g, "").replace(/^0+/, ""));
      }}
      className={className}
    />
  );
}
