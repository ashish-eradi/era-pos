import { useState } from 'react';
import { Action, Field, request, values } from '@era/ui';

type Session = { merchantId: string; role: string; token: string };
type Choices = { selection: string; stores: { id: string; name: string; role: string }[] };

export function StoreLogin({ enter }: { enter: (session: Session) => Promise<void> }) {
  const [sent,setSent] = useState(false);
  const [choices,setChoices] = useState<Choices>();
  return <>
    <Action title="Email sign-in code" description="Returning to a store? Use the email address on your membership." run={async form => {
      await request('store-login/email','',{email:values(form).email});
      setSent(true); setChoices(undefined);
      return 'Check your inbox. You can request another code after one minute.';
    }}><Field name="email" type="email" label="Store account email" /></Action>
    {sent && !choices && <Action title="Verify sign-in code" run={async form => {
      setChoices(await request<Choices>('store-login/verify','',{code:values(form).loginCode.trim()}));
      return '';
    }}><Field name="loginCode" type="password" label="Email verification code" /></Action>}
    {choices && (choices.stores.length ? <Action title="Open store" run={async form => {
      await enter(await request<Session>('store-login/select',choices.selection,{merchantId:values(form).store}));
      return '';
    }}><label>Store<select name="store">{choices.stores.map(store =>
      <option key={store.id} value={store.id}>{store.name} ? {store.role} ? {store.id}</option>)}</select></label></Action>
      : <p>No active store memberships for this address.</p>)}
    <p>For an expired invitation or lost mailbox, contact your store owner or ERA onboarding contact to verify your identity and restore access.</p>
  </>;
}
