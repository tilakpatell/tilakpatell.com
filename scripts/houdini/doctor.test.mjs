import { describe, expect, it } from 'vitest';
import { hythonPath, mcpDir, newest, versionOf } from './doctor.mjs';

describe('houdini doctor', () => {
  it('reads a version from each OS\'s folder name', () => {
    expect(versionOf('Houdini22.0.508')).toEqual([22, 0, 508]);
    expect(versionOf('Houdini 21.0.440')).toEqual([21, 0, 440]);
    expect(versionOf('hfs20.5.613')).toEqual([20, 5, 613]);
    expect(versionOf('Utilities')).toBeNull();
  });

  it('picks the newest install by number, not by text', () => {
    expect(newest(['Houdini22.0.61', 'Houdini22.0.508', 'Houdini21.0.999', 'Utilities'])).toBe('Houdini22.0.508');
    expect(newest(['Utilities'])).toBeNull();
  });

  it('knows where hython is on a Mac and elsewhere', () => {
    expect(hythonPath('darwin', '/Applications/Houdini', 'Houdini22.0.508'))
      .toBe('/Applications/Houdini/Houdini22.0.508/Frameworks/Houdini.framework/Versions/Current/Resources/bin/hython');
    expect(hythonPath('linux', '/opt', 'hfs22.0.508')).toBe('/opt/hfs22.0.508/bin/hython');
  });

  it('finds houdini-mcp from HOUDINI_MCP_DIR first', () => {
    expect(mcpDir({ HOUDINI_MCP_DIR: '/x/houdinimcp' })).toBe('/x/houdinimcp');
    expect(mcpDir({})).toMatch(/tools[\\/]houdinimcp$/);
  });
});
