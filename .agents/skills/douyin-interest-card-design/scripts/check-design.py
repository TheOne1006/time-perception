import argparse
import json
import re
from pathlib import Path


NATIVE_REASONS = {'user-no-image', 'numeric-data', 'semantic-geometry', 'text-task'}

TEMPLATE_TYPES = {5}
CARD_RENDER_MODES = {0, 1}
IMMERSIVE_SIDES = ('top', 'bottom', 'right', 'left')


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def immersive_errors(value):
    errors = []
    if not isinstance(value, dict):
        return ['CardRenderMode=1 requires an immersive object with safeArea and detailButton']
    safe_area = value.get('safeArea')
    if not isinstance(safe_area, dict):
        errors.append('immersive.safeArea is required')
    else:
        api = safe_area.get('api')
        if api in ('useImmersiveSafeArea', 'useImmersiveSafeArea()'):
            if 'fallback' in safe_area:
                errors.append('immersive.safeArea: keep fallback in useImmersiveSafeArea only')
        elif nonempty(api) and 'getSystemInfoSync' in api:
            # 兼容已交付的旧版 DESIGN.md。
            fallback = safe_area.get('fallback')
            for side in IMMERSIVE_SIDES:
                if not isinstance(fallback, dict) or not nonempty(fallback.get(side)):
                    errors.append(f'immersive.safeArea.fallback.{side} is required')
        else:
            errors.append('immersive.safeArea.api must name useImmersiveSafeArea()')
    button = value.get('detailButton')
    if not isinstance(button, dict):
        errors.append('immersive.detailButton is required')
    else:
        mode = button.get('mode')
        if mode not in ('custom', 'none'):
            errors.append('immersive.detailButton.mode must be custom or none (platform detail button is not supported)')
        if mode == 'custom' and not nonempty(button.get('landingPage')):
            errors.append('immersive.detailButton.landingPage must state the landing-page handoff when mode is custom')
    return errors


def validate_design(content, project_root):
    errors = []
    sections = re.findall(r'^## 视觉交接契约\s*\n(.*?)(?=^## |\Z)', content, re.M | re.S)
    if len(sections) != 1:
        return ['DESIGN.md must contain exactly one 视觉交接契约 section']
    blocks = re.findall(r'^```json\s*\n(.*?)^```\s*$', sections[0], re.M | re.S)
    if len(blocks) != 1:
        return ['视觉交接契约 must contain one JSON block']
    try:
        contract = json.loads(blocks[0])
    except json.JSONDecodeError as error:
        return [f'Invalid contract JSON: {error.msg}']
    if not isinstance(contract, dict):
        return ['Contract must be an object']
    template_type = contract.get('templateType', 5)
    if not isinstance(template_type, int) or template_type not in TEMPLATE_TYPES:
        errors.append('templateType must be 5')
    card_render_mode = contract.get('cardRenderMode', 0)
    if isinstance(card_render_mode, bool) or not isinstance(card_render_mode, int) or card_render_mode not in CARD_RENDER_MODES:
        errors.append('cardRenderMode must be 0 or 1')
    card_type = contract.get('cardType')
    if card_type is not None and (not isinstance(card_type, str) or card_type not in {'interest', 'post'}):
        errors.append('cardType must be interest or post when present')
    immersive = contract.get('immersive')
    is_immersive = card_render_mode == 1
    if is_immersive:
        if card_type is not None and card_type != 'post':
            errors.append('CardRenderMode=1 requires cardType post when present')
        errors.extend(immersive_errors(immersive))
    elif immersive is not None:
        errors.append('immersive is only valid when cardRenderMode is 1')
    surface = contract.get('surface')
    mode = contract.get('mode')
    if not isinstance(surface, str) or surface not in {'OpenCard', 'MicroApp', 'both'}:
        errors.append('surface must be OpenCard, MicroApp or both')
    if not isinstance(mode, str) or mode not in {'image', 'native'}:
        errors.append('mode must be image or native')
    reason = contract.get('nativeReason')
    if mode == 'native' and (not isinstance(reason, str) or reason not in NATIVE_REASONS):
        errors.append('nativeReason must use a documented no-image condition, not simple interaction or background')
    if mode == 'image' and reason is not None:
        errors.append('image mode cannot also claim a no-image exception')
    if not nonempty(contract.get('basis')):
        errors.append('basis must explain the task-content decision')
    if not nonempty(contract.get('visualFocus')):
        errors.append('visualFocus must state one visible focal point derived from theme and gameplay')
    assets = contract.get('assets')
    if not isinstance(assets, list):
        errors.append('assets must be an array')
        assets = []
    known_ids = set()
    ready_ids = set()
    for asset in assets:
        if not isinstance(asset, dict) or not nonempty(asset.get('id')):
            errors.append('Each asset needs an id')
            continue
        asset_id = asset['id']
        if asset_id in known_ids:
            errors.append(f'Duplicate asset id: {asset_id}')
        known_ids.add(asset_id)
        valid = True
        for field, allowed in [('role', {'subject', 'scene'}), ('status', {'ready'})]:
            if not isinstance(asset.get(field), str) or asset[field] not in allowed:
                errors.append(f'{asset_id}: {field} must be one of {sorted(allowed)}')
                valid = False
        if not nonempty(asset.get('observation')):
            errors.append(f'{asset_id}: actual image observation is required')
            valid = False
        resource = asset.get('resourceFile')
        if not nonempty(resource):
            errors.append(f'{asset_id}: resourceFile is required')
            valid = False
        else:
            path = (project_root / resource).resolve()
            if not path.is_relative_to(project_root.resolve()) or not path.is_file() or path.suffix.lower() not in {'.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg', '.json', '.js', '.mjs', '.ts', '.tsx'}:
                errors.append(f'{asset_id}: resourceFile must be an existing project resource or mapping, not the design prose')
                valid = False
        if valid:
            ready_ids.add(asset_id)
    if mode == 'image' and not ready_ids:
        errors.append('image mode requires ready subject assets, not only background/icon or a pending plan')
    states = contract.get('states')
    if not isinstance(states, list):
        errors.append('states must be an array')
        states = []
    # Earlier immersive drafts have only safeAreaContent and fullBleed.
    # Once a card uses the interaction fields, check them across all its states.
    extended = is_immersive and any(
        isinstance(item, dict) and item.get('surface') == 'OpenCard'
        and any(key in item for key in ('action', 'feedback', 'protection'))
        for item in states
    )
    card_action = False
    covered = set()
    allowed_surfaces = {'OpenCard', 'MicroApp'} if surface == 'both' else {surface} if isinstance(surface, str) else set()
    for state in states:
        if not isinstance(state, dict):
            errors.append('Each state must be an object')
            continue
        state_surface, name = state.get('surface'), state.get('state')
        if not isinstance(state_surface, str) or state_surface not in allowed_surfaces or name not in ('initial', 'result'):
            errors.append('State surface/state does not match the requested output')
        elif is_immersive and (state_surface, name) in covered:
            errors.append(f'Duplicate state: {state_surface}/{name}')
        else:
            covered.add((state_surface, name))
        if extended and state_surface == 'OpenCard':
            if not nonempty(state.get('protection')):
                errors.append(f'OpenCard/{name}: protection is required')
            if 'action' in state or 'feedback' in state:
                if nonempty(state.get('action')) and nonempty(state.get('feedback')):
                    card_action = True
                else:
                    errors.append(f'OpenCard/{name}: action and feedback must be paired')
        state_fields = ['focalContent', 'safeAreaContent', 'fullBleed'] if is_immersive else ['focalContent', 'small', 'larger']
        for field in state_fields:
            if not nonempty(state.get(field)):
                errors.append(f'{state_surface}/{name}: {field} is required')
        references = state.get('assetIds')
        if not isinstance(references, list) or any(not isinstance(value, str) for value in references):
            errors.append(f'{state_surface}/{name}: assetIds must be a string array')
        elif any(value not in ready_ids for value in references):
            errors.append(f'{state_surface}/{name}: assetIds references unavailable assets')
        elif mode == 'image' and not references:
            errors.append(f'{state_surface}/{name}: subject consumption cannot be empty in image mode')
    if extended and not card_action:
        errors.append('At least one OpenCard state must describe action and feedback')
    required = set()
    if surface in ('both', 'OpenCard'):
        required.update({('OpenCard', 'initial'), ('OpenCard', 'result')})
    if surface in ('both', 'MicroApp'):
        required.add(('MicroApp', 'result'))
    if required - covered:
        errors.append(f'Missing state coverage: {sorted(required - covered)}')
    return errors


def main():
    parser = argparse.ArgumentParser(description='Check design handoff completeness, not visual quality or runtime behavior')
    parser.add_argument('design', type=Path)
    arguments = parser.parse_args()
    try:
        errors = validate_design(arguments.design.read_text(), arguments.design.resolve().parent)
    except (OSError, UnicodeError) as error:
        errors = [str(error)]
    print(json.dumps({'ok': not errors, 'errors': errors, 'scope': 'handoff structure only; verify prose, images and rendered output separately'}, ensure_ascii=False))
    return 1 if errors else 0


if __name__ == '__main__':
    raise SystemExit(main())
