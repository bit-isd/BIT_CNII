import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/primitives';
import { useAuth } from './auth';

const IDLE_MS = 60 * 60_000; // matches the server's SESSION_IDLE_MINUTES default
const WARN_MS = 5 * 60_000;
const EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'] as const;

/**
 * Signs the administrator out after an hour without interaction. Needed in addition to the server-side
 * idle timeout because background data refreshes would otherwise keep an unattended session alive.
 */
export function IdleLogout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const last = useRef(Date.now());
  const [warning, setWarning] = useState(false);
  const [remaining, setRemaining] = useState(WARN_MS);

  useEffect(() => {
    let throttle = 0;
    const bump = () => {
      const now = Date.now();
      if (now - throttle < 1000) return;
      throttle = now;
      last.current = now;
    };
    EVENTS.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = setInterval(() => {
      const idle = Date.now() - last.current;
      if (idle >= IDLE_MS) {
        clearInterval(timer);
        void logout().then(() => navigate('/admin/login?reason=idle', { replace: true }));
      } else if (idle >= IDLE_MS - WARN_MS) {
        setWarning(true);
        setRemaining(IDLE_MS - idle);
      } else setWarning(false);
    }, 5000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(timer);
    };
  }, [logout, navigate]);

  const minutes = Math.max(1, Math.ceil(remaining / 60_000));
  return (
    <Dialog open={warning} onOpenChange={(o) => { if (!o) { last.current = Date.now(); setWarning(false); } }}>
      {warning && (
        <DialogContent title="Are you still there?" description={`For security you will be signed out in about ${minutes} minute${minutes === 1 ? '' : 's'} due to inactivity.`}>
          <div className="flex justify-end">
            <Button onClick={() => { last.current = Date.now(); setWarning(false); }}>Stay signed in</Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
