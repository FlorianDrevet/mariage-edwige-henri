namespace Mariage.Application.Common.Interfaces.Services;

public interface IBlobService
{
    public Task<string> UploadFileAsync(Stream fileStream, string fileName);
    public Task<string> UploadPictureAsync(Stream fileStream, string fileName);
    public Task DeleteFileAsync(string fileName);
    public Task<List<string>> GetAllFilesPhotgraphAsync();
    public string GetPictureCdnUrl(string pictureUrl);

    /// <summary>
    /// Opens a picture from one of the configured picture containers for download.
    /// </summary>
    /// <param name="pictureUrl">The URL of the stored picture.</param>
    /// <param name="cancellationToken">Token to cancel the asynchronous operation.</param>
    /// <returns>The picture stream and filename, or null when the picture is unavailable.</returns>
    public Task<(Stream Content, string FileName)?> GetPictureDownloadAsync(
        string pictureUrl, CancellationToken cancellationToken);
}
