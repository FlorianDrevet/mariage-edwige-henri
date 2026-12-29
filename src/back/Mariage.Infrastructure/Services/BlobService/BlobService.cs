using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Mariage.Application.Common.Interfaces.Services;
using Microsoft.Extensions.Options;

namespace Mariage.Infrastructure.Services.BlobService;

public class BlobService(
    IOptions<BlobSettings> blobStorageSettings,
    IHttpClientFactory httpClientFactory)
    : IBlobService
{
    private readonly BlobServiceClient _blobServiceClient =
        new BlobServiceClient(blobStorageSettings.Value.ConnectionString);

    private readonly BlobServiceClient _blobServiceClientPictures =
        new BlobServiceClient(blobStorageSettings.Value.ConnectionStringPictures);

    private Uri? PictureCdnUri =>
        Uri.TryCreate(blobStorageSettings.Value.PictureCdnBaseUrl, UriKind.Absolute, out var uri) &&
        uri.Scheme == Uri.UriSchemeHttps && uri.UserInfo.Length == 0 && uri.AbsolutePath == "/" &&
        uri.Query.Length == 0 && uri.Fragment.Length == 0 ? uri : null;

    public string GetPictureCdnUrl(string pictureUrl)
    {
        var cdn = PictureCdnUri;
        if (cdn is null || !Uri.TryCreate(pictureUrl, UriKind.Absolute, out var picture) ||
            picture.Query.Length != 0 || picture.Fragment.Length != 0 || picture.UserInfo.Length != 0)
        {
            return pictureUrl;
        }

        var containers = new[]
        {
            _blobServiceClientPictures.GetBlobContainerClient(blobStorageSettings.Value.ContainerPicturesName),
            _blobServiceClientPictures.GetBlobContainerClient(blobStorageSettings.Value.ContainerPicturePhotographName)
        };

        return containers.Any(container =>
            string.Equals(picture.GetLeftPart(UriPartial.Authority), container.Uri.GetLeftPart(UriPartial.Authority),
                StringComparison.OrdinalIgnoreCase) &&
            picture.AbsolutePath.StartsWith(container.Uri.AbsolutePath.TrimEnd('/') + "/", StringComparison.Ordinal))
            ? cdn.GetLeftPart(UriPartial.Authority) + picture.AbsolutePath
            : pictureUrl;
    }

    public async Task<string> UploadFileAsync(Stream fileStream, string fileName)
    {
        var containerClient = _blobServiceClient.GetBlobContainerClient(blobStorageSettings.Value.ContainerName);
        await containerClient.CreateIfNotExistsAsync(PublicAccessType.Blob);
        var blobClient = containerClient.GetBlobClient(fileName);
        await blobClient.UploadAsync(fileStream, true);
        return blobClient.Uri.ToString();
    }

    public async Task<string> UploadPictureAsync(Stream fileStream, string fileName)
    {
        var containerClient =
            _blobServiceClientPictures.GetBlobContainerClient(blobStorageSettings.Value.ContainerPicturesName);
        await containerClient.CreateIfNotExistsAsync(PublicAccessType.Blob);
        var blobClient = containerClient.GetBlobClient(fileName);
        await blobClient.UploadAsync(fileStream, true);
        return blobClient.Uri.ToString();
    }

    public async Task DeleteFileAsync(string fileName)
    {
        var containerClient = _blobServiceClient.GetBlobContainerClient(blobStorageSettings.Value.ContainerName);
        var blobClient = containerClient.GetBlobClient(fileName);
        await blobClient.DeleteIfExistsAsync();
    }

    public async Task<List<string>> GetAllFilesPhotgraphAsync()
    {
        return await GetAllFilesBlobAsync(blobStorageSettings.Value.ContainerPicturePhotographName);
    }

    /// <inheritdoc />
    public async Task<(Stream Content, string FileName)?> GetPictureDownloadAsync(
        string pictureUrl, CancellationToken cancellationToken)
    {
        if (!Uri.TryCreate(pictureUrl, UriKind.Absolute, out var pictureUri) ||
            (pictureUri.Scheme != Uri.UriSchemeHttps && pictureUri.Scheme != Uri.UriSchemeHttp))
        {
            return null;
        }

        Uri? cdnDownload = null;
        if (PictureCdnUri is { } cdn && pictureUri.UserInfo.Length == 0 && pictureUri.Query.Length == 0 &&
            pictureUri.Fragment.Length == 0 &&
            string.Equals(pictureUri.GetLeftPart(UriPartial.Authority), cdn.GetLeftPart(UriPartial.Authority),
                StringComparison.OrdinalIgnoreCase))
        {
            cdnDownload = pictureUri;
            pictureUri = new Uri(_blobServiceClientPictures.Uri, pictureUri.AbsolutePath);
        }

        var containers = new[]
        {
            _blobServiceClientPictures.GetBlobContainerClient(blobStorageSettings.Value.ContainerPicturesName),
            _blobServiceClientPictures.GetBlobContainerClient(blobStorageSettings.Value.ContainerPicturePhotographName)
        };

        foreach (var container in containers)
        {
            if (!string.Equals(pictureUri.GetLeftPart(UriPartial.Authority),
                    container.Uri.GetLeftPart(UriPartial.Authority), StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var prefix = container.Uri.AbsolutePath.TrimEnd('/') + "/";
            if (!pictureUri.AbsolutePath.StartsWith(prefix, StringComparison.Ordinal))
            {
                continue;
            }

            var blobName = Uri.UnescapeDataString(pictureUri.AbsolutePath[prefix.Length..]);
            if (string.IsNullOrWhiteSpace(blobName) || blobName.Length > 1024 ||
                blobName.Contains('\\') || blobName.Any(char.IsControl) ||
                blobName.Split('/').Any(segment => segment is "." or ".."))
            {
                return null;
            }

            try
            {
                if (cdnDownload is not null)
                {
                    try
                    {
                        using var client = httpClientFactory.CreateClient(nameof(BlobService));
                        return (await client.GetStreamAsync(cdnDownload, cancellationToken), Path.GetFileName(blobName));
                    }
                    catch (HttpRequestException) { }
                    catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested) { }
                }

                var response = await container.GetBlobClient(blobName)
                    .DownloadStreamingAsync(cancellationToken: cancellationToken).ConfigureAwait(false);
                return (response.Value.Content, Path.GetFileName(blobName));
            }
            catch (RequestFailedException exception) when (exception.Status == 404)
            {
                return null;
            }
        }

        return null;
    }

    private async Task<List<string>> GetAllFilesBlobAsync(string nameContainer)
    {
        var containerClient = _blobServiceClientPictures.GetBlobContainerClient(nameContainer);
        var blobLinks = new List<string>();

        await foreach (var blobItem in containerClient.GetBlobsAsync())
        {
            var blobClient = containerClient.GetBlobClient(blobItem.Name);
            blobLinks.Add(blobClient.Uri.ToString());
        }

        return blobLinks;
    }
}
