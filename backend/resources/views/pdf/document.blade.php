@php($start = $rtl ? 'right' : 'left')
@php($end = $rtl ? 'left' : 'right')
<style>
    body { font-size: 10pt; color: #1f2937; }
    table { width: 100%; border-collapse: collapse; }
    td, th { vertical-align: top; }
    .muted { color: #6b7280; font-size: 9pt; }
    .title { font-size: 18pt; font-weight: bold; color: #111827; }
    .stamp { font-size: 11pt; font-weight: bold; color: #b91c1c; }
    .box td { padding: 6pt 8pt; border: 0.5pt solid #d1d5db; }
    .lines th { background-color: #f3f4f6; padding: 6pt; border-bottom: 1pt solid #9ca3af; font-size: 9pt; }
    .lines td { padding: 6pt; border-bottom: 0.3pt solid #e5e7eb; }
    .totals td { padding: 4pt 6pt; }
    .totals .strong td { font-weight: bold; border-top: 0.8pt solid #9ca3af; }
    .amount { font-size: 16pt; font-weight: bold; }
    .sign { border-top: 0.5pt solid #6b7280; padding-top: 5pt; text-align: center; }
</style>

<htmlpagefooter name="pages">
    <table><tr>
        <td class="muted" style="text-align: {{ $start }}">{{ $company->name }}</td>
        <td class="muted" style="text-align: {{ $end }}">{{ $title }} {{ $number }} — {PAGENO} / {nbpg}</td>
    </tr></table>
</htmlpagefooter>
<sethtmlpagefooter name="pages" value="on" />

<table>
    <tr>
        @if ($logo)
            <td style="width: 32mm; text-align: {{ $start }}"><img src="{{ $logo }}" style="max-width: 28mm; max-height: 22mm" /></td>
        @endif
        <td style="text-align: {{ $start }}">
            <div style="font-size: 13pt; font-weight: bold">{{ $company->name }}</div>
            @if ($company->address)
                <div class="muted">{!! nl2br(e($company->address)) !!}</div>
            @endif
            @if ($taxNumber)
                <div class="muted">{{ __('Tax number') }}: {{ $taxNumber }}</div>
            @endif
        </td>
        <td style="text-align: {{ $end }}">
            <div class="title">{{ $title }}</div>
            <div style="font-size: 11pt">{{ $number }}</div>
            @if ($stamp)
                <div class="stamp">{{ $stamp }}</div>
            @endif
        </td>
    </tr>
</table>

<br />

@if ($party)
    <table>
        <tr>
            <td style="text-align: {{ $start }}">
                <div class="muted">{{ $party['label'] }}</div>
                <div style="font-size: 11pt; font-weight: bold">{{ $party['name'] }}</div>
                @foreach ($party['lines'] as $line)
                    <div class="muted">{{ $line }}</div>
                @endforeach
            </td>
            <td style="width: 65mm">
                <table>
                    @foreach ($details as [$label, $value])
                        <tr>
                            <td class="muted" style="text-align: {{ $start }}; padding: 2pt">{{ $label }}</td>
                            <td style="text-align: {{ $end }}; padding: 2pt">{{ $value }}</td>
                        </tr>
                    @endforeach
                </table>
            </td>
        </tr>
    </table>
@else
    <table class="box">
        @foreach (array_chunk($details, 2) as $pair)
            <tr>
                @foreach ($pair as [$label, $value])
                    <td style="width: 50%; text-align: {{ $start }}"><span class="muted">{{ $label }}</span><br />{{ $value }}</td>
                @endforeach
                @if (count($pair) === 1)
                    <td style="width: 50%"></td>
                @endif
            </tr>
        @endforeach
    </table>
@endif

@if ($amount)
    <br />
    <table class="box"><tr><td style="text-align: center"><span class="amount">{{ $amount }}</span><br />{{ $words }}</td></tr></table>
@endif

@if ($rows)
    <br />
    <table class="lines" repeat_header="1">
        <thead>
            <tr>
                @foreach ($columns as [$heading, $align])
                    <th style="text-align: {{ $align === 'end' ? $end : $start }}">{{ $heading }}</th>
                @endforeach
            </tr>
        </thead>
        <tbody>
            @foreach ($rows as $row)
                <tr>
                    @foreach ($row as $i => $cell)
                        <td style="text-align: {{ $columns[$i][1] === 'end' ? $end : $start }}">{{ $cell }}</td>
                    @endforeach
                </tr>
            @endforeach
        </tbody>
    </table>
@endif

@if ($totals)
    <br />
    <table style="page-break-inside: avoid"><tr>
        <td style="width: 50%; text-align: {{ $start }}; padding-top: 6pt" class="muted">{{ $words }}</td>
        <td>
            <table class="totals">
                @foreach ($totals as $row)
                    <tr class="{{ isset($row[2]) ? 'strong' : '' }}">
                        <td style="text-align: {{ $start }}">{{ $row[0] }}</td>
                        <td style="text-align: {{ $end }}">{{ $row[1] }}</td>
                    </tr>
                @endforeach
            </table>
        </td>
    </tr></table>
@endif

@if ($notes)
    <br />
    <div style="text-align: {{ $start }}"><span class="muted">{{ __('Notes') }}</span><br />{!! nl2br(e($notes)) !!}</div>
@endif

@if ($signatures)
    <br /><br /><br /><br />
    <table style="page-break-inside: avoid"><tr>
        <td class="sign" style="width: 40%">{{ $signatures[0] }}</td>
        <td></td>
        <td class="sign" style="width: 40%">{{ $signatures[1] }}</td>
    </tr></table>
@endif
