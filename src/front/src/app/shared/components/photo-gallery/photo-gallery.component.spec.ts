import {ComponentFixture, TestBed} from '@angular/core/testing';
import {By} from '@angular/platform-browser';
import {PhotoGalleryComponent} from './photo-gallery.component';
import {PhotoViewerComponent} from '../photo-viewer/photo-viewer.component';

describe('PhotoGalleryComponent', () => {
  let fixture: ComponentFixture<PhotoGalleryComponent>;
  let gallery: PhotoGalleryComponent;
  const image = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PhotoGalleryComponent, PhotoViewerComponent]
    }).compileComponents();
    fixture = TestBed.createComponent(PhotoGalleryComponent);
    gallery = fixture.componentInstance;
    gallery.photos = [{urlImage: image}, {urlImage: image}, {urlImage: image}];
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  function viewer(): PhotoViewerComponent {
    return fixture.debugElement.query(By.directive(PhotoViewerComponent)).componentInstance;
  }

  function dialog(): HTMLDialogElement {
    return fixture.nativeElement.querySelector('dialog');
  }

  it('opens the selected tile and shows download only inside the viewer', () => {
    const tiles = fixture.nativeElement.querySelectorAll('.photo-tile') as NodeListOf<HTMLButtonElement>;
    expect(tiles.length).toBe(3);
    expect(fixture.nativeElement.querySelectorAll('.photo-tile a').length).toBe(0);
    expect(dialog().open).toBeFalse();
    tiles[1].click();
    fixture.detectChanges();
    expect(dialog().open).toBeTrue();
    expect(viewer().activeIndex).toBe(1);
    expect(dialog().querySelector('.viewer-download')).not.toBeNull();
    expect(dialog().textContent).toContain('Photo 2 / 3');
  });

  it('navigates with arrow keys and restores focus and scrolling on close', async () => {
    const originalOverflow = document.documentElement.style.overflow;
    (fixture.nativeElement.querySelector('.photo-tile') as HTMLButtonElement).click();
    fixture.detectChanges();
    dialog().dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft', bubbles: true}));
    fixture.detectChanges();
    expect(viewer().activeIndex).toBe(2);
    dialog().dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
    fixture.detectChanges();
    expect(viewer().activeIndex).toBe(0);
    const closed = new Promise<void>(resolve => dialog().addEventListener('close', () => resolve(), {once: true}));
    viewer().closePhoto(dialog());
    await closed;
    fixture.detectChanges();
    expect(dialog().open).toBeFalse();
    expect(document.documentElement.style.overflow).toBe(originalOverflow);
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.photo-tile'));
  });

  it('loads the next page when navigating past the last available photo', () => {
    gallery.hasMore = true;
    fixture.detectChanges();
    const loadMore = jasmine.createSpy('loadMore');
    gallery.loadMore.subscribe(loadMore);
    (fixture.nativeElement.querySelectorAll('.photo-tile')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(loadMore).toHaveBeenCalled();
    viewer().navigate(1);
    gallery.loadingMore = true;
    fixture.detectChanges();
    gallery.photos = [...gallery.photos, {urlImage: image}];
    gallery.loadingMore = false;
    fixture.detectChanges();
    expect(viewer().activeIndex).toBe(3);
    expect(dialog().textContent).toContain('Photo 4 / 4');
  });

  it('downloads remote photos through the authenticated download callback', async () => {
    const download = jasmine.createSpy('download').and.resolveTo(new Blob(['photo']));
    gallery.downloadRemote = download;
    fixture.detectChanges();
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    const photo = {urlImage: 'https://storage.example/photo.jpg'};
    const event = new MouseEvent('click', {cancelable: true});
    await viewer().downloadPhoto(event, photo);
    expect(event.defaultPrevented).toBeTrue();
    expect(download).toHaveBeenCalledOnceWith(photo);
    expect(click).toHaveBeenCalledTimes(1);
    expect(viewer().downloadError).toBeFalse();
  });

  it('offers the original image when a remote download fails', async () => {
    gallery.downloadRemote = () => Promise.reject(new Error('Unavailable'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.photo-tile') as HTMLButtonElement).click();
    await viewer().downloadPhoto(new MouseEvent('click', {cancelable: true}),
      {urlImage: 'https://storage.example/photo.jpg'});
    fixture.detectChanges();
    expect(dialog().querySelector('[role="status"] a')).not.toBeNull();
  });
});
