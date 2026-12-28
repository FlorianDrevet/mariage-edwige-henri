using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Mariage.Application.Common.Interfaces.Services;
using Microsoft.Extensions.Options;

namespace Mariage.Infrastructure.Services.BlobService;

public class BlobService(
    IOptions<BlobSettings> blobStorageSettings)
    : IBlobService
{
    private readonly BlobServiceClient _blobServiceClient =
        new BlobServiceClient(blobStorageSettings.Value.ConnectionString);

    private readonly BlobServiceClient _blobServiceClientPictures =
        new BlobServiceClient(blobStorageSettings.Value.ConnectionStringPictures);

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
