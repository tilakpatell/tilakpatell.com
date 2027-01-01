// The world does the loading. Skipping changes only the camera's shot.
import { useEffect, useState } from 'react';
import { usePrepareProgress } from '../../../runtime';
import './descent.css';

const flight = { id: 'flight' };

export default function DescentProgress({ descent }) {
  const [skipped, setSkipped] = useState(false);
  const { value } = usePrepareProgress(flight);
  const skip = () => {
    if (descent.skip()) setSkipped(true);
  };
  useEffect(() => {
    const key = (e) => {
      if (e.code !== 'Escape' || e.repeat || e.defaultPrevented || skipped) return;
      if (descent.skip()) {
        e.preventDefault();
        setSkipped(true);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [descent, skipped]);

  const percent = Math.floor(value * 100);
  return (
    <div className="descent-progress">
      <span role="status">{percent < 100 ? 'Preparing landing' : 'Landing ready'}</span>
      <progress value={value} max="1" aria-label="Landing progress" />
      <span aria-hidden="true">{percent}%</span>
      {!skipped && <button type="button" className="btn btn-sm" onClick={skip}>Skip animation <kbd className="kbd descent-key">Esc</kbd></button>}
    </div>
  );
}
