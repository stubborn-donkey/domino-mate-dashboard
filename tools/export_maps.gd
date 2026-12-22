# 게임(DominoMate)의 스테이지 맵을 대시보드가 읽을 수 있는 JSON 파일로 뽑는 도구.
#
# 쓰는 법 (게임 저장소 폴더에서 실행):
#   godot --headless --import
#   godot --headless --script <대시보드 폴더>/tools/export_maps.gd -- <저장할 폴더>
#
# 만들어지는 파일
#   stages.json     스테이지 맵 전부 + 말·유물 이름표
#   challenge.json  시험용 도전 맵 27개 (진짜 게임과 같은 방식으로 압축한 것)와 압축 전 내용
extends SceneTree

func _init() -> void:
	var rules = load("res://rules.gd")
	var record = load("res://board_record.gd")
	var out_dir: String = OS.get_cmdline_user_args()[0]

	# 1) 스테이지 맵: 판 번호표(pond_3 등)를 열쇠로 저장
	var levels := {}
	for i in rules.LEVELS.size():
		levels[rules.level_id(i)] = {name = rules.LEVELS[i].n, board = slim(rules.gen_level(i))}

	# 2) 이름표: 도전 맵에는 말 종류(type)만 있어서 모양·속성을 여기서 찾음
	var foes := {}
	for k in rules.FOES:
		var f: Dictionary = rules.FOES[k]
		foes[k] = {pc = f.get("pc", "king"), el = f.imm}
	var relics := {}
	for k in rules.RELICS:
		relics[k] = rules.RELICS[k].n
	var themes := []
	for s in rules.STAGES:
		themes.append(s.th)
	save(out_dir + "/stages.json", {theme_order = rules.THEME_ORDER, theme_names = rules.TNAME,
		challenge_themes = themes, foes = foes, relics = relics, levels = levels})

	# 3) 시험용 도전 맵
	var game = load("res://main.gd").new()
	for k in 14:
		game.add_piece(["n", "n", "n", "big"][k % 4], ["", "", "water", "fire", "elec"][k % 5])
	var packs := []
	for i in 27:
		seed(4242 + i)
		var m: Dictionary = rules.gen(i % 9 + 1, game.hand, {}, int(i / 9.0), 0)
		packs.append({packed = record.pack_map(m, game.hand, {}, 4242 + i, 0), plain = m})
	save(out_dir + "/challenge.json", packs)
	print("OK ", levels.size(), " levels")
	quit()

# 그림에 필요한 것만 남기기
func slim(m: Dictionary) -> Dictionary:
	var ens := []
	for e in m.enemies:
		ens.append({x = e.x, y = e.y, type = e.type, pc = "queen" if e.get("kind") == "mid" else e.get("pc", "king"), el = e.get("imm", ""), weak = e.get("weak", ""), hp = e.hp})
	var sol := []
	for line in m.sol:
		for d in line:
			sol.append("%d,%d,%d,%s,%s" % [d.x, d.y, d.dir, d.p.k, d.p.el])
	return {W = m.W, H = m.H, cells = m.cells, enemies = ens, balls = m.balls, doms = m.doms, sol = sol}

func save(path: String, data) -> void:
	FileAccess.open(path, FileAccess.WRITE).store_string(JSON.stringify(data))
