import type {AppState, ArchivePhoto} from '../types/app';

export interface ArchiveFile {
  id: 'all' | 'favorites' | string;
  name: string;
  count: number;
  kind: 'all' | 'favorites' | 'tab';
  /** Its newest photographs, shown as small prints beside the folder's name. */
  peek: ArchivePhoto[];
}

/** The folders in the archive drawer, front to back: everything, favourites, then the named tabs, newest first. */
export function archiveFiles(state: Pick<AppState, 'archive' | 'archiveTabs'>): ArchiveFile[] {
  const recent = [...state.archive].sort((a, b) => b.createdAt - a.createdAt);
  const file = (
    id: string,
    name: string,
    kind: ArchiveFile['kind'],
    holds: (photo: ArchivePhoto) => boolean,
  ): ArchiveFile => {
    const photos = recent.filter(holds);
    return {id, name, kind, count: photos.length, peek: photos.slice(0, 3)};
  };
  return [
    file('all', 'All', 'all', () => true),
    file('favorites', 'Favourites', 'favorites', photo => photo.favorite),
    ...state.archiveTabs
      .map(t => file(t.id, t.name, 'tab', photo => photo.categories.includes(t.id)))
      .reverse(),
  ];
}
