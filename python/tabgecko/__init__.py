from .client import AdbrowserClient, AdbrowserError

TabGeckoClient = AdbrowserClient
TabGeckoError = AdbrowserError

__version__ = "0.7.17"
__all__ = ["TabGeckoClient", "TabGeckoError", "AdbrowserClient", "AdbrowserError", "__version__"]
