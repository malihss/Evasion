using System.Net;
using System.Net.Mail;
using System.Text;

namespace Wayfarer.Api.Mail;

/// <summary>
/// Sends the site's e-mails. With an SMTP account configured (Smtp:Host, Smtp:Port, Smtp:User, Smtp:Password, Smtp:From)
/// messages are really sent; otherwise each message is saved as an .eml file in the outbox folder so nothing is lost.
/// Sending never makes the calling action fail.
/// </summary>
public sealed class EmailService(IConfiguration config, ILogger<EmailService> log)
{
    public bool Live => !string.IsNullOrWhiteSpace(config["Smtp:Host"]);
    public string Outbox => config["Mail:Outbox"] ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Library", "Application Support", "Evasion", "outbox");

    public async Task Send(string to, string subject, string title, string bodyHtml, string? buttonText = null, string? buttonUrl = null)
    {
        var html = Layout(title, bodyHtml, buttonText, buttonUrl);
        var from = config["Smtp:From"] ?? "ÉVASION <no-reply@evasion.example>";
        try
        {
            if (Live)
            {
                using var msg = new MailMessage { From = new MailAddress(ParseAddress(from).Address, ParseAddress(from).DisplayName), Subject = subject, Body = html, IsBodyHtml = true, BodyEncoding = Encoding.UTF8, SubjectEncoding = Encoding.UTF8 };
                msg.To.Add(to);
                using var smtp = new SmtpClient(config["Smtp:Host"], int.TryParse(config["Smtp:Port"], out var p) ? p : 587)
                { EnableSsl = config["Smtp:Ssl"] != "false", Credentials = new NetworkCredential(config["Smtp:User"], config["Smtp:Password"]) };
                await smtp.SendMailAsync(msg);
                log.LogInformation("E-mail sent to {To}: {Subject}", to, subject);
            }
            else
            {
                Directory.CreateDirectory(Outbox);
                var file = Path.Combine(Outbox, $"{DateTime.UtcNow:yyyyMMdd-HHmmss}-{Guid.NewGuid().ToString("N")[..8]}.eml");
                var eml = $"From: {from}\r\nTo: {to}\r\nSubject: =?utf-8?B?{Convert.ToBase64String(Encoding.UTF8.GetBytes(subject))}?=\r\nDate: {DateTime.UtcNow:R}\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\n\r\n{html}";
                await File.WriteAllTextAsync(file, eml);
                log.LogInformation("No SMTP account configured: e-mail to {To} saved in {File}", to, file);
            }
        }
        catch (Exception e) { log.LogWarning(e, "Could not send the e-mail to {To}", to); }
    }

    private static MailAddress ParseAddress(string s) => new(s);
    private static string E(string s) => WebUtility.HtmlEncode(s);

    private static string Layout(string title, string body, string? buttonText, string? buttonUrl) => $"""
<!DOCTYPE html><html lang="fr"><body style="margin:0;background:#f4eee2;font-family:Helvetica,Arial,sans-serif;color:#242824">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border-radius:18px;overflow:hidden">
<tr><td style="background:#173d35;padding:22px 28px;color:#e7c98a;font-family:Georgia,serif;font-size:22px;letter-spacing:4px">ÉVASION</td></tr>
<tr><td style="padding:28px">
<h1 style="font-family:Georgia,serif;font-weight:normal;font-size:26px;margin:0 0 14px">{E(title)}</h1>
<div style="font-size:15px;line-height:1.6">{body}</div>
{(buttonUrl is null ? "" : $"<p style=\"margin:26px 0 6px\"><a href=\"{E(buttonUrl)}\" style=\"background:#c7a56a;color:#1d241f;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold;display:inline-block\">{E(buttonText ?? "Ouvrir")}</a></p>")}
</td></tr>
<tr><td style="padding:16px 28px 24px;font-size:12px;color:#7a7f78;border-top:1px solid #ece4d3">Évasion Voyages · Plus qu’un voyage… une expérience de voyage complète.<br>Vous recevez cet e-mail suite à une action sur votre compte Évasion.</td></tr>
</table></td></tr></table></body></html>
""";

    public static string Html(string s) => E(s);
}
