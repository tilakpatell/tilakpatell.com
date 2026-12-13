// The archive’s sheets (places/HomeUse.jsx opens them, by name): `press`,
// the résumé come off the press in the print room. It is the one-page
// résumé’s own data (src/data/resume.js, the same as Resume.pdf’s): the
// name, the roles, the projects and the school. The PDF itself is a link,
// to take away. E at the press counts the thing done (homeDo.js: the use
// spot `print`); the sheet only shows what was printed.

import { profile } from '../../../../data/profile';
import { resume } from '../../../../data/resume';

export function Press({ close }) {
  const school = resume.education;
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <ul className="home-card-lines">
        {resume.experience.map((r) => (
          <li key={r.id}>
            {r.title}: {r.subtitle}, {r.when}
          </li>
        ))}
        {resume.projects.map((p) => (
          <li key={p.id}>{p.title}</li>
        ))}
        {school ? <li>{[school.school, school.degree].filter(Boolean).join(', ')}</li> : null}
      </ul>
      <p className="home-card-links">
        <a className="home-card-link" href={profile.resume.href} download={profile.resume.filename} data-sheet-first="">
          Take the PDF
        </a>
        <button type="button" className="home-card-link" onClick={close}>
          Leave it on the press
        </button>
      </p>
    </div>
  );
}
Press.title = 'The résumé, printed';
Press.sub = `${resume.name}: one page, warm off the press`;
