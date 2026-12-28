import {Component, ElementRef, EventEmitter, Input, Output, QueryList, ViewChildren} from '@angular/core';
import {PhotoGalleryItem} from '../../models/photo-gallery-item.model';

@Component({
  standalone: false,
  selector: 'app-photo-gallery',
  templateUrl: './photo-gallery.component.html',
  styleUrl: './photo-gallery.component.scss'
})
export class PhotoGalleryComponent {
  @Input() photos: readonly PhotoGalleryItem[] = [];
  @Input() title = 'Les photos';
  @Input() totalCount?: number;
  @Input() landscape = false;
  @Input() hasMore = false;
  @Input() loadingMore = false;
  @Input() downloadRemote?: (photo: PhotoGalleryItem) => Promise<Blob>;
  @Input() canDelete?: (photo: PhotoGalleryItem) => boolean;
  @Output() deletePhoto = new EventEmitter<PhotoGalleryItem>();
  @Output() loadMore = new EventEmitter<void>();

  @ViewChildren('galleryPhoto', {read: ElementRef})
  private galleryPhotos!: QueryList<ElementRef<HTMLButtonElement>>;

  focusPhoto(index: number): void {
    const tile = this.galleryPhotos.get(index)?.nativeElement;
    tile?.focus({preventScroll: true});
    tile?.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }
}
