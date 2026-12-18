import type { FolderNode, TreeFile } from "../../util/libraryTree";
import { isExpanded } from "../../util/folderExpansion";

export interface FolderListHandlers {
  onToggle(path: string, open: boolean): void;
  onPick(file: TreeFile): void;
}

export interface FolderListOptions {
  expanded: readonly string[];
  /** Opens every folder while a search is active, without touching the saved state. */
  forceOpen: boolean;
  isDocked(path: string): boolean;
  emptyText: string;
}

/** The folders and their sounds, as nested details elements. */
export class FolderList {
  constructor(
    private readonly host: HTMLElement,
    private readonly handlers: FolderListHandlers,
  ) {}

  render(tree: readonly FolderNode[], options: FolderListOptions): void {
    this.host.empty();
    if (tree.length === 0) {
      this.host.createDiv({ cls: "bsb-sb-empty", text: options.emptyText });
      return;
    }
    for (const node of tree) this.renderNode(this.host, node, options);
  }

  /** Greys the sounds that are already in the dock, without a full render. */
  refreshDocked(isDocked: (path: string) => boolean): void {
    for (const el of Array.from(this.host.querySelectorAll<HTMLButtonElement>(".bsb-sb-file"))) {
      const docked = isDocked(el.dataset.path ?? "");
      el.toggleClass("is-docked", docked);
      el.disabled = docked;
    }
  }

  private renderNode(parent: HTMLElement, node: FolderNode, options: FolderListOptions): void {
    const details = parent.createEl("details", { cls: "bsb-sb-folder" });
    details.dataset.path = node.path;
    details.open = options.forceOpen || isExpanded(options.expanded, node.path);

    const summary = details.createEl("summary", { cls: "bsb-sb-folder-title" });
    summary.createSpan({ cls: "bsb-sb-folder-name", text: node.name });
    summary.createSpan({ cls: "bsb-sb-folder-count", text: String(node.files.length) });

    details.addEventListener("toggle", () => {
      if (options.forceOpen) return;
      if (details.open === isExpanded(options.expanded, node.path)) return;
      this.handlers.onToggle(node.path, details.open);
    });

    const body = details.createDiv({ cls: "bsb-sb-folder-body" });
    for (const file of node.files) {
      const docked = options.isDocked(file.path);
      const btn = body.createEl("button", {
        cls: docked ? "bsb-sb-file is-docked" : "bsb-sb-file",
        text: file.name.replace(/\.[^./]+$/, ""),
        attr: { type: "button", title: file.name },
      });
      btn.dataset.path = file.path;
      btn.disabled = docked;
      btn.onclick = () => this.handlers.onPick(file);
    }
    for (const child of node.children) this.renderNode(body, child, options);
  }
}
