"use client";
import type { SelectHTMLAttributes } from "react";

import {
  Children,
  cloneElement,
  isValidElement,
  useState,
  type ReactElement,
} from "react";
type OptionProps = {
  value?: string | number;
  selected?: boolean;
};
/** Keep the native select appearance and the approved selected state without option warnings. */
export function Select({
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const options = Children.toArray(children).filter(
    isValidElement,
  ) as ReactElement<OptionProps>[];
  const selected =
    options.find((o) => o.props.selected)?.props.value ??
    options[0]?.props.value ??
    "";
  const [local, setLocal] = useState(selected);
  const controlled = Boolean((props as Record<string, unknown>)["data-change"]);
  return (
    <select
      {...props}
      value={controlled ? selected : local}
      onChange={(e) => {
        setLocal(e.target.value);
        props.onChange?.(e);
      }}
    >
      {options.map((o, i) =>
        cloneElement(o, {
          selected: undefined,
          key: o.key ?? i,
        }),
      )}
    </select>
  );
}
