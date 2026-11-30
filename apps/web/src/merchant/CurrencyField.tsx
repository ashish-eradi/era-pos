type Props = {
  name: string;
  label: string;
  currency: 'INR' | 'USD';
  initialMinor?: number;
  maxMinor: number;
  positive?: boolean;
};

export function CurrencyField({ name, label, currency, initialMinor, maxMinor, positive }: Props) {
  return <label>{label} ({currency})
    <input name={name} type="number" inputMode="decimal" required step="0.01"
      min={positive ? '0.01' : '0'} max={maxMinor / 100}
      defaultValue={initialMinor === undefined ? undefined : (initialMinor / 100).toFixed(2)} />
  </label>;
}

export function minorUnits(value: FormDataEntryValue | null) {
  if (typeof value !== 'string' || !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value))
    throw new Error('Enter a nonnegative amount with up to two decimal places.');
  const [whole, fraction = ''] = value.split('.');
  const amount = Number(whole + fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount)) throw new Error('Amount is too large.');
  return amount;
}
