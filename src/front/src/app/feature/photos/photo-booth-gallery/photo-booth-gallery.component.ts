import {Component} from '@angular/core';
import {PHOTO_BOOTH_FILES} from './photo-booth-images';

@Component({
  standalone: false,
  selector: 'app-photo-booth-gallery',
  templateUrl: './photo-booth-gallery.component.html',
  styleUrl: './photo-booth-gallery.component.scss'
})
export class PhotoBoothGalleryComponent {
  readonly photos = PHOTO_BOOTH_FILES.map((fileName, index) => ({
    urlImage: 'assets/pictures/photo-booth/' + fileName,
    downloadName: fileName,
    alt: 'Photo du Photo Booth n° ' + (index + 1)
  }));
}
