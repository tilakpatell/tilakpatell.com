import { DISHES } from '../menu';
import { StationIcon } from './icons';

// A dish's picture (../thumbs.js, through the party's tiffin.thumb), or its
// station's icon while there's none to draw it with. `pic`: the picture
// function; `size`: in px.
export default function Thumb({ id, pic, size = 40, className = '', label = false }) {
  const url = pic?.(id) ?? '';
  const d = DISHES[id];
  const name = d?.name ?? id;
  return (
    <span className={`tf-thumb ${className}`.trim()} style={{ '--tf-thumb': `${size}px` }} title={label ? undefined : name}>
      {url ? <img src={url} alt={label ? '' : name} width={size} height={size} draggable={false} /> : <StationIcon kind={d?.station ?? 'plating'} title={label ? undefined : name} />}
    </span>
  );
}
