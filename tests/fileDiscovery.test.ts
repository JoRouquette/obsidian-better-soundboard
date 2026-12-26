import { describe, expect, it } from 'vitest';
import { App, TFile, TFolder } from './stubs/obsidian';
import { findAudioFiles, listSubfolders } from '../util/fileDiscovery';

// Les modules testés reçoivent la doublure à la place du vrai `App` (alias vitest).
function makeApp(): never {
  const app = new App();
  const root = new TFolder('Sounds');
  const rain = new TFolder('Sounds/Rain');
  const abc = new TFolder('Sounds/Abc');
  root.children = [rain, abc, new TFile('Sounds/readme.md')];
  app.vault.files = [
    root,
    rain,
    abc,
    new TFile('Sounds/Rain/storm.OGG'),
    new TFile('Sounds/Abc/note.md'),
    new TFile('Elsewhere/loud.ogg'),
  ];
  return app as never;
}

describe('listSubfolders', () => {
  it('liste les sous-dossiers directs, triés', () => {
    expect(listSubfolders(makeApp(), 'Sounds')).toEqual(['Sounds/Abc', 'Sounds/Rain']);
  });

  it('rend une liste vide pour un dossier inconnu', () => {
    expect(listSubfolders(makeApp(), 'Nope')).toEqual([]);
  });
});

describe('findAudioFiles', () => {
  it('filtre par extension, sans tenir compte de la casse, dans les dossiers demandés', () => {
    const files = findAudioFiles(makeApp(), ['Sounds'], ['ogg', '.mp3']);
    expect(files.map((file) => file.path)).toEqual(['Sounds/Rain/storm.OGG']);
  });
});
