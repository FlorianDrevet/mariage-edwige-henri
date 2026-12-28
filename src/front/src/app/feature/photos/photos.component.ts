import {Component, OnInit, ViewChild} from '@angular/core';
import {AuthService} from "../../shared/services/auth.service";
import {environment} from "../../../environments/environment";
import {PicturesApi} from "../../shared/apis/pictures.api";
import {PhotoListComponent} from "../../shared/components/photo-list/photo-list.component";
import {PictureFilterEnum} from "../../shared/enums/pictureFilter.enum";

@Component({
  standalone: false,
  selector: 'app-photos',
  templateUrl: './photos.component.html',
  styleUrl: './photos.component.scss'
})
export class PhotosMariageComponent implements OnInit {
  constructor(protected AuthService: AuthService, protected picturesApi: PicturesApi) {
  }

  selectedFilter: PictureFilterEnum = PictureFilterEnum.PHOTO_BOOTH;

  @ViewChild(PhotoListComponent) photoListComponent?: PhotoListComponent;

  daysLeft: number = 0;
  targetDate: Date = new Date(environment['date_wedding']);

  ngOnInit(): void {
    const currentDate = new Date();
    const difference = this.targetDate.getTime() - currentDate.getTime();
    this.daysLeft = Math.ceil(difference / (1000 * 60 * 60 * 24));
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('ImageFile', file);
    input.value = '';
    this.picturesApi.uploadPicture(formData).then(() => {
      if (this.selectedFilter === PictureFilterEnum.ALL) {
        this.photoListComponent?.Reset(PictureFilterEnum.ALL);
      } else {
        this.selectedFilter = PictureFilterEnum.ALL;
      }
    });
  }

  onFilterChange(filter: PictureFilterEnum) {
    if (this.selectedFilter === filter) return;
    this.selectedFilter = filter;
  }

  protected readonly PictureFilterEnum = PictureFilterEnum;
}
