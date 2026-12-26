/**
 * Doublure minimale des parties de l'API Obsidian utilisées par les modules testés.
 * L'API réelle n'existe que dans Obsidian ; on n'ajoute ici que ce que les tests exigent.
 */

export class TAbstractFile {
  path = '';
  name = '';
}

export class TFile extends TAbstractFile {
  extension = '';
  basename = '';

  constructor(path: string) {
    super();
    this.path = path;
    this.name = path.split('/').pop() ?? path;
    const dot = this.name.lastIndexOf('.');
    this.extension = dot >= 0 ? this.name.slice(dot + 1) : '';
    this.basename = dot >= 0 ? this.name.slice(0, dot) : this.name;
  }
}

export class TFolder extends TAbstractFile {
  children: TAbstractFile[] = [];

  constructor(path: string) {
    super();
    this.path = path;
    this.name = path.split('/').pop() ?? path;
  }
}

export const Platform = { isMobile: false, isDesktop: true, isDesktopApp: true };

export function normalizePath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/|\/$/g, '');
}

export class App {
  vault = {
    files: [] as TAbstractFile[],
    getAllLoadedFiles(): TAbstractFile[] {
      return this.files;
    },
    getAbstractFileByPath(path: string): TAbstractFile | null {
      return this.files.find((file) => file.path === path) ?? null;
    },
  };
}

/** Messages affichés par `new Notice(...)`, dans l'ordre, pour les assertions. */
export class Notice {
  static messages: string[] = [];

  constructor(message: string) {
    Notice.messages.push(message);
  }
}

export class Component {
  addChild<T>(child: T): T {
    return child;
  }

  registerDomEvent(): void {}

  registerEvent(): void {}
}
