import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Api, DemoUser } from '../lib/api';
import { setThemeColor } from '../lib/ui';

const BLURB: Record<string, string> = {
  op_lucas: 'En forme · objectif maintien · photographie ses repas',
  op_karim: 'Genou en Plan de retour · nouvelle montre en calibration',
  op_thomas: 'Objectif sèche · ne saisit rien · pas de sync depuis 3 jours',
  op_hugo: 'Nouvel arrivant · premier lancement (inscription)',
  op_zev: 'Vraie montre · synchro Garmin Connect en direct',
  doc_morel: 'Espace staff santé (ordinateur)',
  chief_dubois: 'Version 2.0 · tendances d’équipe',
};

export function Login({ api, onPick }: { api: Api; onPick: (u: DemoUser) => void }) {
  const [users, setUsers] = useState<DemoUser[]>([]);
  useEffect(() => {
    setThemeColor('#F5F7F5');
    api.users().then(setUsers);
  }, [api]);
  return (
    <div className="screen">
      <div className="login">
        <h1>Ta santé,<br /><em>au quotidien.</em></h1>
        <p className="muted" style={{ margin: 0 }}>Prototype · choisis un profil de démonstration{api.mode === 'local' ? ' (mode hors-ligne, données fictives)' : ''}.</p>
        <div className="who">
          {users.map((u) => (
            <button key={u.id} onClick={() => onPick(u)} disabled={u.role === 'chief'} style={u.role === 'chief' ? { opacity: 0.5 } : undefined}>
              <span className="avatar" aria-hidden>{(u.callsign ?? u.firstName).slice(0, 2)}</span>
              <span>
                <strong style={{ fontSize: 16, fontWeight: 600 }}>{u.callsign ?? (u.role === 'doc' ? `Doc · ${u.firstName} ${u.lastName}` : `${u.firstName} ${u.lastName}`)}</strong>
                <small>{u.callsign ? `${u.firstName} · ` : ''}{BLURB[u.id] ?? u.role}</small>
              </span>
              <ChevronRight size={18} aria-hidden />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
