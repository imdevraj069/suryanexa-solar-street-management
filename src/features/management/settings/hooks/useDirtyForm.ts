"use client";

import { useCallback, useMemo, useState } from "react";

export interface FieldDiff<T extends Record<string, unknown>> {
  key: keyof T;
  label: string;
  oldValue: T[keyof T];
  newValue: T[keyof T];
}

export interface UseDirtyFormOptions<T extends Record<string, unknown>> {
  initialValues: T;
  labels?: Partial<Record<keyof T, string>>;
  validate?: (values: T) => Partial<Record<keyof T, string>>;
}

export function useDirtyForm<T extends Record<string, unknown>>({
  initialValues,
  labels,
  validate,
}: UseDirtyFormOptions<T>) {
  const [original, setOriginal] = useState<T>(initialValues);
  const [values, setValues] = useState<T>(initialValues);

  const setField = useCallback(
    <K extends keyof T>(key: K, nextValue: T[K]) => {
      setValues((prev) => ({ ...prev, [key]: nextValue }));
    },
    []
  );

  const patchValues = useCallback((patch: Partial<T>) => {
    setValues((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetTo = useCallback((nextOriginal: T) => {
    setOriginal(nextOriginal);
    setValues(nextOriginal);
  }, []);

  const discard = useCallback(() => {
    setValues(original);
  }, [original]);

  const commit = useCallback((saved?: T) => {
    const next = saved ?? values;
    setOriginal(next);
    setValues(next);
  }, [values]);

  const diffs = useMemo<FieldDiff<T>[]>(() => {
    const list: FieldDiff<T>[] = [];
    (Object.keys(values) as Array<keyof T>).forEach((key) => {
      const prevVal = original[key];
      const nextVal = values[key];
      if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
        list.push({
          key,
          label: labels?.[key] || String(key),
          oldValue: prevVal,
          newValue: nextVal,
        });
      }
    });
    return list;
  }, [original, values, labels]);

  const errors = useMemo<Partial<Record<keyof T, string>>>(() => {
    if (!validate) return {};
    return validate(values);
  }, [validate, values]);

  const hasErrors = useMemo(
    () => Object.values(errors).some((e) => Boolean(e)),
    [errors]
  );

  return {
    original,
    values,
    setValues,
    setField,
    patchValues,
    resetTo,
    discard,
    commit,
    diffs,
    dirty: diffs.length > 0,
    errors,
    hasErrors,
  };
}
