using Mariage.Infrastructure.Services.BlobService;
using Microsoft.Extensions.Options;

var connection = "DefaultEndpointsProtocol=https;AccountName=stoweh;AccountKey=YQ==;EndpointSuffix=core.windows.net";
var handler = new PictureHandler();
var service = new BlobService(Options.Create(new BlobSettings
{
    ConnectionString = connection,
    ConnectionStringPictures = connection,
    ContainerName = "gifts",
    ContainerPicturesName = "pictures",
    ContainerPicturePhotographName = "photograph",
    PictureCdnBaseUrl = "https://images.example.fr"
}), new PictureClientFactory(handler));

const string origin = "https://stoweh.blob.core.windows.net";
const string cdn = "https://images.example.fr";
foreach (var container in new[] { "pictures", "photograph" })
{
    var path = $"/{container}/photo%20un.jpg";
    if (service.GetPictureCdnUrl(origin + path) != cdn + path) throw new Exception("URL CDN incorrecte");
}

foreach (var url in new[] { origin + "/gifts/a.jpg", origin + "/pictures/a.jpg?sig=example",
             "https://other.example/pictures/a.jpg", "https://stoweh.blob.core.windows.net.evil.example/pictures/a.jpg" })
{
    if (service.GetPictureCdnUrl(url) != url) throw new Exception("URL hors périmètre modifiée");
}

if (await service.GetPictureDownloadAsync(cdn + "/gifts/a.jpg", default) is not null)
    throw new Exception("Conteneur hors périmètre accepté");

var download = await service.GetPictureDownloadAsync(cdn + "/pictures/a.jpg", default)
    ?? throw new Exception("Téléchargement CDN indisponible");
await using (download.Content)
{
    if (handler.Url != cdn + "/pictures/a.jpg" || download.FileName != "a.jpg" || download.Content.ReadByte() != 42)
        throw new Exception("Téléchargement CDN incorrect");
}

sealed class PictureClientFactory(PictureHandler handler) : IHttpClientFactory
{
    public HttpClient CreateClient(string name) => new(handler, disposeHandler: false);
}

sealed class PictureHandler : HttpMessageHandler
{
    public string? Url { get; private set; }

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Url = request.RequestUri?.ToString();
        return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.OK)
        {
            Content = new ByteArrayContent([42])
        });
    }
}
