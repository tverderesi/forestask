import qrcode from "qrcode-generator";

/** A local QR matrix, never a URL, external image or persisted credential. */
function matrixPath(uri: string) {
  // An unusually large or non-ASCII response falls back to the manual key.
  // Better Auth supplies a percent-encoded ASCII otpauth URI.
  if (uri.length > 1024 || !/^[\x21-\x7e]+$/.test(uri)) return undefined;
  try {
    const code = qrcode(0, "M");
    code.addData(uri, "Byte");
    code.make();
    const size = code.getModuleCount();
    // Four white modules on every side are required for reliable scanning.
    const paths: string[] = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (code.isDark(y, x)) paths.push(`M${x + 4},${y + 4}h1v1h-1z`);
      }
    }
    return { size: size + 8, path: paths.join("") };
  } catch {
    // Never log the credential or block manual enrollment on encoding failure.
    return undefined;
  }
}

export function AuthenticatorQRCode({ uri, label, unavailable }: { uri: string; label: string; unavailable: string }) {
  const matrix = matrixPath(uri);
  if (!matrix) return <p>{unavailable}</p>;
  return <svg role="img" aria-label={label} viewBox={`0 0 ${matrix.size} ${matrix.size}`}
    width="240" height="240" className="my-3 block h-auto max-w-full" shapeRendering="crispEdges">
    <rect width={matrix.size} height={matrix.size} fill="#fff" />
    <path fill="#000" d={matrix.path} />
  </svg>;
}
