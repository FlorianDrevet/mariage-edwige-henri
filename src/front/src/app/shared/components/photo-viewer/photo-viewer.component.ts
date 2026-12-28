import {DOCUMENT} from '@angular/common';
import {
  ChangeDetectorRef, Component, ElementRef, EventEmitter, Inject, Input,
  OnChanges, OnDestroy, Output, SimpleChanges, ViewChild
} from '@angular/core';
import {PhotoGalleryItem} from '../../models/photo-gallery-item.model';

interface PageScrollState {
  htmlOverflow: string;
  bodyOverflow: string;
  bodyPosition: string;
  bodyTop: string;
  bodyWidth: string;
  scrollY: number;
}

@Component({
  standalone: false,
  selector: 'app-photo-viewer',
  templateUrl: './photo-viewer.component.html',
  styleUrl: './photo-viewer.component.scss'
})
export class PhotoViewerComponent implements OnChanges, OnDestroy {
  @Input() photos: readonly PhotoGalleryItem[] = [];
  @Input() hasMore = false;
  @Input() loadingMore = false;
  @Input() downloadRemote?: (photo: PhotoGalleryItem) => Promise<Blob>;
  @Input() canDelete?: (photo: PhotoGalleryItem) => boolean;
  @Output() deletePhoto = new EventEmitter<PhotoGalleryItem>();
  @Output() closed = new EventEmitter<number>();
  @Output() loadMore = new EventEmitter<void>();

  @ViewChild('photoDialog', {static: true})
  private photoDialog!: ElementRef<HTMLDialogElement>;

  activeIndex: number | null = null;
  downloadPending = false;
  downloadError = false;
  private pageScrollState: PageScrollState | null = null;
  private pointerStart: {x: number; y: number} | null = null;
  private downloadRequest = 0;
  private pendingNext = false;
  private destroyed = false;

  constructor(@Inject(DOCUMENT) private document: Document, private cdr: ChangeDetectorRef) {}

  get activePhoto(): PhotoGalleryItem | undefined {
    return this.activeIndex === null ? undefined : this.photos[this.activeIndex];
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.pendingNext || this.activeIndex === null) return;
    if (this.activeIndex + 1 < this.photos.length) {
      this.pendingNext = false;
      this.activeIndex++;
      this.resetDownload();
    } else if (changes['loadingMore'] && !this.loadingMore) {
      this.pendingNext = false;
    }
  }

  openPhoto(index: number): void {
    const dialog = this.photoDialog.nativeElement;
    const view = this.document.defaultView;
    if (!view || dialog.open || !this.photos[index]) return;

    this.activeIndex = index;
    this.downloadError = false;
    this.cdr.detectChanges();

    const html = this.document.documentElement;
    const body = this.document.body;
    this.pageScrollState = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      scrollY: view.scrollY
    };
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${this.pageScrollState.scrollY}px`;
    body.style.width = '100%';
    dialog.showModal();
    this.prefetchPhotos();
  }

  closePhoto(dialog: HTMLDialogElement): void {
    if (dialog.open) dialog.close();
  }

  onDialogClosed(): void {
    const index = this.activeIndex;
    this.activeIndex = null;
    this.pendingNext = false;
    this.pointerStart = null;
    this.resetDownload();
    this.restorePageScroll();
    if (index !== null && !this.destroyed) this.closed.emit(index);
  }

  onDialogClick(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) this.closePhoto(dialog);
  }

  onDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      this.navigate(event.key === 'ArrowLeft' ? -1 : 1);
    }
  }

  navigate(direction: -1 | 1): void {
    if (this.activeIndex === null) return;
    if (direction === 1 && this.activeIndex === this.photos.length - 1 && this.hasMore) {
      this.pendingNext = true;
      if (!this.loadingMore) this.loadMore.emit();
      return;
    }
    if (this.photos.length < 2) return;
    this.pendingNext = false;
    this.activeIndex = (this.activeIndex + direction + this.photos.length) % this.photos.length;
    this.resetDownload();
    this.prefetchPhotos();
  }

  private prefetchPhotos(): void {
    if (this.hasMore && !this.loadingMore && this.activeIndex !== null &&
        this.activeIndex >= this.photos.length - 2) {
      this.loadMore.emit();
    }
  }

  onPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse') return;
    this.pointerStart = {x: event.clientX, y: event.clientY};
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  onPointerUp(event: PointerEvent): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) >= Math.abs(dy) * 1.25) {
      this.navigate(dx < 0 ? 1 : -1);
    }
  }

  onPointerCancel(): void {
    this.pointerStart = null;
  }

  downloadName(photo: PhotoGalleryItem): string {
    if (photo.downloadName) return photo.downloadName;
    const filename = photo.urlImage.split(/[?#]/)[0].split('/').pop() || 'photo.jpg';
    try {
      return decodeURIComponent(filename);
    } catch {
      return filename;
    }
  }

  async downloadPhoto(event: MouseEvent, photo: PhotoGalleryItem): Promise<void> {
    const view = this.document.defaultView;
    if (!view) return;

    let url: URL;
    try {
      url = new URL(photo.urlImage, view.location.href);
    } catch {
      event.preventDefault();
      this.downloadError = true;
      return;
    }
    if (url.origin === view.location.origin) return;

    event.preventDefault();
    if (this.downloadPending) return;
    const request = ++this.downloadRequest;
    this.downloadPending = true;
    this.downloadError = false;
    try {
      let blob: Blob;
      if (this.downloadRemote) {
        blob = await this.downloadRemote(photo);
      } else {
        const response = await view.fetch(url.href, {credentials: 'omit'});
        if (!response.ok) throw new Error('Download failed');
        blob = await response.blob();
      }
      if (this.destroyed || request !== this.downloadRequest) return;
      const objectUrl = view.URL.createObjectURL(blob);
      const link = this.document.createElement('a');
      link.href = objectUrl;
      link.download = this.downloadName(photo);
      this.document.body.appendChild(link);
      link.click();
      link.remove();
      view.setTimeout(() => view.URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      if (!this.destroyed && request === this.downloadRequest) this.downloadError = true;
    } finally {
      if (request === this.downloadRequest) this.downloadPending = false;
    }
  }

  requestDelete(photo: PhotoGalleryItem, dialog: HTMLDialogElement): void {
    if (!this.canDelete?.(photo)) return;
    this.closePhoto(dialog);
    this.deletePhoto.emit(photo);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.resetDownload();
    this.restorePageScroll();
  }

  private resetDownload(): void {
    this.downloadRequest++;
    this.downloadPending = false;
    this.downloadError = false;
  }

  private restorePageScroll(): void {
    const state = this.pageScrollState;
    const view = this.document.defaultView;
    if (!state || !view) return;
    this.document.documentElement.style.overflow = state.htmlOverflow;
    const body = this.document.body;
    body.style.overflow = state.bodyOverflow;
    body.style.position = state.bodyPosition;
    body.style.top = state.bodyTop;
    body.style.width = state.bodyWidth;
    this.pageScrollState = null;
    view.scrollTo(0, state.scrollY);
  }
}
