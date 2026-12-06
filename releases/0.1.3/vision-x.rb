class VisionX < Formula
  desc "Lightweight, security-hardened terminal coding agent for Employza Vision X"
  homepage "https://employza.pl/vision-x"
  version "0.1.3"
  license :cannot_represent

  resource "third-party-notices" do
    url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.3/THIRD_PARTY_NOTICES.txt"
    sha256 "729fde07b098b8f252e6680f859e56db8aa807bb39c4e039548043bbc122273e"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.3/vision-x-darwin-arm64"
      sha256 "b4fde885fb84b0df9b8d6f413dc212941d916364a41f3aa56e3810f6564c68e3"
    else
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.3/vision-x-darwin-x64"
      sha256 "3c3cddce6791615ffc6a383ec6c6eee6c6eda7273d4382e17371c4d5716ed9b4"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.3/vision-x-linux-arm64"
      sha256 "f772765681fde44a2f1031f09ce0fe4ea3e1cfe532f307b0af8a28d75006922d"
    else
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.3/vision-x-linux-x64"
      sha256 "255a29c8ac5dc70c0782893f71846e4220414777b6c396d63382ef585c08c771"
    end
  end

  def install
    bin.install Dir["vision-x*"].first => "vision-x"
    resource("third-party-notices").stage do
      pkgshare.install "THIRD_PARTY_NOTICES.txt"
    end
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/vision-x --version")
  end
end
