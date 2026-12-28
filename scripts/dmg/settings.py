# 설치 창의 dmgbuild 설정. scripts/dmg.sh가 쓴다. 창과 아이콘 배치는 DachsRun과 같다.
# 아이콘 자리는 background.swift의 흰 칸과 맞아야 한다.
import os.path

app = defines['app']

format = 'UDZO'
files = [app]
symlinks = {'Applications': '/Applications'}
icon = os.path.join(app, 'Contents', 'Resources', 'icon.icns')
background = defines['background']

# 창 높이는 제목줄과 아래 막대를 포함해 배경(660x400)보다 크다.
window_rect = ((180, 120), (660, 462))
default_view = 'icon-view'
show_status_bar = False
show_tab_view = False
show_toolbar = False
show_sidebar = False
icon_size = 128
text_size = 13
arrange_by = None
icon_locations = {'DachsTown.app': (160, 202), 'Applications': (500, 202)}
