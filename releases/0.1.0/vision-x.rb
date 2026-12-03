class VisionX < Formula
  desc "Lightweight, security-hardened terminal coding agent for Employza Vision X"
  homepage "https://employza.pl/vision-x"
  version "0.1.0"
  license :cannot_represent

  resource "third-party-notices" do
    url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.0/THIRD_PARTY_NOTICES.txt"
    sha256 "3238d1195697dd5661d619ea82d79354495da11bd1d7fa33a8d06defc9aa566d"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.0/vision-x-darwin-arm64"
      sha256 "db5ac167e26d48ed14448888210c00b298b062f1b617b5349746eac23dcacd96"
    else
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.0/vision-x-darwin-x64"
      sha256 "c98b3b6ccc3ad890625a33d92b55253e297fa4e39c50743cfa36131c7f7a0d23"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.0/vision-x-linux-arm64"
      sha256 "f24505dd042d4d226ad33bde558f70994fcc38c6043302dcebd49a3783c38496"
    else
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.0/vision-x-linux-x64"
      sha256 "a9dc160651c7f66399436f7eeabde1ce8ef7b043e1104fb1f298aa9a748eefb1"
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
