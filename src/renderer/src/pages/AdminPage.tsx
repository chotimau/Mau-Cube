import { useState } from 'react';

import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Icon } from '../components/icons/Icon';
import { hashForRoute } from '../navigation/routes';

const ADMIN_CAPABILITIES = [
  'View registered local accounts and their information.',
  'Disable, reactivate or delete accounts. Destructive actions need confirmation.',
  'Inspect and manage local application data.',
  'Log administrative actions. Passwords are never accessible.',
];

/**
 * Admin section entry. Phase 2 has no account system, so this page always shows
 * the restricted state. The navigation entry, route metadata and this gate are
 * ready for the real permission system in Phase 7.
 */
export function AdminPage() {
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Administration"
        title="Administrator access"
        description="This section is reserved for authorised local administrators."
      />

      <section className="panel admin-gate" aria-labelledby="admin-gate-title">
        <span className="admin-gate__icon" aria-hidden="true">
          <Icon name="admin" size={22} />
        </span>
        <span className="badge badge--restricted">Restricted · Phase 7</span>
        <h2 id="admin-gate-title" className="panel__title">
          This area needs an administrator account
        </h2>
        <p className="panel__text">
          Mau Cube has no accounts or sign-in in this build. The Admin section is prepared for Phase
          7, when local accounts and administrator permissions are added.
        </p>
        <p className="panel__text">
          Permission checks will run in the desktop process, not only in this interface. No
          administrative tools are active in the current build.
        </p>
        <div className="panel__actions">
          <Button variant="primary" icon="info" onClick={() => setInfoOpen(true)}>
            What belongs in Admin?
          </Button>
          <Button href={hashForRoute('home')} variant="ghost" icon="home">
            Back to Home
          </Button>
        </div>
      </section>

      <Dialog
        open={infoOpen}
        title="Planned for the Admin section"
        onClose={() => setInfoOpen(false)}
        footer={
          <Button variant="secondary" onClick={() => setInfoOpen(false)}>
            Close
          </Button>
        }
      >
        <p>
          The exact tools and layout will be fixed in Phase 7. The Master Specification proposes:
        </p>
        <ul className="planned-list">
          {ADMIN_CAPABILITIES.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}
