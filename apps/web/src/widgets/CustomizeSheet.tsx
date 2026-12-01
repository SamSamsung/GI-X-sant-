import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WidgetId, WidgetPref } from '@gix/core';
import { Sheet } from '../components/Sheet';
import { haptic } from '../lib/ui';

export const WIDGET_LABEL: Record<WidgetId, { name: string; hint: string }> = {
  scores: { name: 'Scores', hint: 'Santé, Forme, Sommeil, Douleur, Nutrition' },
  checkin: { name: 'Check-in du matin', hint: 'Humeur + douleur en 10 s' },
  glucose: { name: 'Glycémie', hint: 'Courbe du jour et repas' },
  sleep: { name: 'Sommeil', hint: 'Phases de la nuit' },
  protein: { name: 'Protéines', hint: '% de l’objectif' },
  intake: { name: 'Apports du jour', hint: 'Macros, hydratation, actions rapides' },
  events: { name: 'Historique', hint: 'Exercices, consignes, événements' },
  calendar: { name: 'Calendrier', hint: 'Check-up, séances, Récup' },
  team: { name: 'Mon équipe', hint: 'Classement et défis' },
};

function Row({ w, onToggle }: { w: WidgetPref; onToggle: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: w.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 2 : undefined }} className={isDragging ? 'dragging' : ''}>
      <span className="handle" {...attributes} {...listeners} aria-label={`Déplacer ${WIDGET_LABEL[w.id].name}`}>
        <GripVertical size={20} aria-hidden />
      </span>
      <div>
        <div style={{ fontWeight: 600, fontSize: 15, opacity: w.visible ? 1 : 0.55 }}>{WIDGET_LABEL[w.id].name}</div>
        <div className="hint">{WIDGET_LABEL[w.id].hint}</div>
      </div>
      <button className={`toggle ${w.visible ? 'on' : ''}`} role="switch" aria-checked={w.visible} aria-label={`Afficher ${WIDGET_LABEL[w.id].name}`} onClick={onToggle} />
    </li>
  );
}

export function CustomizeSheet({ open, layout, onClose, onSave }: { open: boolean; layout: WidgetPref[]; onClose: () => void; onSave: (l: WidgetPref[]) => void }) {
  const [items, setItems] = useState(layout);
  useEffect(() => {
    setItems(layout);
  }, [layout, open]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    haptic(10);
    const from = items.findIndex((w) => w.id === e.active.id);
    const to = items.findIndex((w) => w.id === e.over!.id);
    setItems(arrayMove(items, from, to));
  };
  return (
    <Sheet open={open} onClose={onClose} label="Personnaliser le tableau de bord">
      <h2>Mes modules</h2>
      <p className="lead">Glisse pour réordonner, masque ce qui ne te sert pas.</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((w) => w.id)} strategy={verticalListSortingStrategy}>
          <ul className="sortable">
            {items.map((w) => (
              <Row key={w.id} w={w} onToggle={() => setItems(items.map((x) => (x.id === w.id ? { ...x, visible: !x.visible } : x)))} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <button
        className="btn primary"
        onClick={() => {
          haptic([10, 30, 10]);
          onSave(items);
        }}
      >
        Enregistrer
      </button>
    </Sheet>
  );
}
