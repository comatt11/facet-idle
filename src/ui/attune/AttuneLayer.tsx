/**
 * Mount point (App): subscribes to attune.start / attune.done / sigil.earned
 * and shows the Attune sequence and Sigil moments. Lab: ?debug&lab=attune.
 */
import { useEffect } from 'preact/hooks';
import { useStore } from '../store-context';
import { AttuneSequence } from './AttuneSequence';
import { attuneLabParams, labResult } from './look';
import { SigilMoment } from './SigilMoment';
import { attuneShow, listenAttune, playAttune, queueSigil } from './state';
import './attune.css';

const lab = typeof location === 'undefined' ? null : attuneLabParams(location.search);

/** Lab: play the Attune (or Sigil) again. */
function replayLab(): void {
  if (!lab) return;
  if (lab.sigil) queueSigil({ realm: lab.sigil, essence: 1 });
  else playAttune({ realm: lab.realm, from: lab.from, result: labResult(lab) });
}

export function AttuneLayer() {
  const store = useStore();
  useEffect(() => listenAttune(store), [store]);
  useEffect(() => {
    if (!lab) return;
    const t = setTimeout(replayLab, 600);
    return () => clearTimeout(t);
  }, []);
  const show = attuneShow.value;
  return (
    <>
      {show && <AttuneSequence key={show.id} show={show} />}
      <SigilMoment />
      {lab && !show && (
        <button type="button" class="attune-lab-replay" onClick={replayLab}>
          Replay {lab.sigil ? 'Sigil' : 'Attune'}
        </button>
      )}
    </>
  );
}
