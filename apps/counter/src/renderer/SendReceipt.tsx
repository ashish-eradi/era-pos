import { useState } from 'react';
import { Send, MessageSquare } from 'lucide-react';
import { AlertBanner } from '@era/ui';

export function SendReceipt({ id }: { id: string }) {
  const [channel, setChannel] = useState<'email' | 'sms' | 'whatsapp' | 'whatsapp-draft'>('email');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <section className="receipt-actions era-card" aria-label="Send digital receipt" style={{ padding: '0.9rem 1rem' }}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const recipient = String(new FormData(form).get('recipient')).trim();
          setBusy(true);
          setMessage('');
          setFailed(false);
          try {
            await window.counter.sendReceipt(id, channel, recipient);
            form.reset();
            setMessage(
              channel === 'whatsapp-draft'
                ? 'WhatsApp draft opened. Review and send it in WhatsApp.'
                : 'Receipt accepted for delivery',
            );
          } catch (error) {
            setFailed(true);
            setMessage(error instanceof Error ? error.message : 'Could not send receipt');
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, boxShadow: 'none' }}>
          <label>
            Send by
            <select
              value={channel}
              onChange={(e) => {
                setChannel(e.target.value as typeof channel);
                setMessage('');
              }}
            >
              <option value="email">Email</option>
              <option value="sms">SMS</option>
              <option value="whatsapp">WhatsApp Business</option>
              <option value="whatsapp-draft">WhatsApp draft</option>
            </select>
          </label>
          <label style={{ flex: 1, minWidth: '13rem' }}>
            {channel === 'email' ? 'Email address' : 'International mobile number'}
            <input key={channel} type={channel === 'email' ? 'email' : 'tel'} name="recipient" required />
          </label>
          <button>
            {channel === 'whatsapp-draft' ? <MessageSquare size={15} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
            {channel === 'whatsapp-draft' ? 'Open WhatsApp draft' : 'Send receipt'}
          </button>
          {message && (
            <div style={{ width: '100%' }}>
              <AlertBanner tone={failed ? 'err' : 'ok'}>{message}</AlertBanner>
            </div>
          )}
        </fieldset>
      </form>
    </section>
  );
}
