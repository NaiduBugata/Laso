@props(['pageError' => null])

@if (session('success'))
    <div class="alert alert-success" role="status">{{ session('success') }}</div>
@endif

@if (session('error'))
    <div class="alert alert-danger" role="alert">{{ session('error') }}</div>
@endif

@if (!empty($pageError))
    <div class="alert alert-danger" role="alert">{{ $pageError }}</div>
@endif

@if ($errors->any())
    <div class="alert alert-danger" role="alert">
        <ul style="margin:0;padding-left:18px;">
            @foreach ($errors->all() as $err)
                <li>{{ $err }}</li>
            @endforeach
        </ul>
    </div>
@endif
