class VisionX < Formula
  desc "Lightweight, security-hardened terminal coding agent for Employza Vision X"
  homepage "https://employza.pl/vision-x"
  version "0.1.2"
  license :cannot_represent

  resource "third-party-notices" do
    url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.2/THIRD_PARTY_NOTICES.txt"
    sha256 "4bab81e39350f93b00082a3995d8e4da0abdac2a087bde30b5380dc4812f5061"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.2/vision-x-darwin-arm64"
      sha256 "608cdbac23e4d3f9472e870a0cc88ad07fc6b865af349bf6ed0191808b5fa1c9"
    else
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.2/vision-x-darwin-x64"
      sha256 "59333ee4f0e66c286387cdea80a28784e17d5cde64d267b6363bf80715ecf064"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.2/vision-x-linux-arm64"
      sha256 "f2f582927771b3b79f8b22f07a466ed72d082666c1157a13c6ccbaaddf9b7038"
    else
      url "https://github.com/employza/vision-x/releases/download/vision-x-v0.1.2/vision-x-linux-x64"
      sha256 "90a1a033e06003209f4f53f183d6e38823f7a419fb5ec4f06377f32b852f60d9"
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
