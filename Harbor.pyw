import sys,ctypes
sys.dont_write_bytecode=True
try:
    from server import main
    main()
except Exception as exc:
    ctypes.windll.user32.MessageBoxW(0,str(exc),'Harbor',16)
